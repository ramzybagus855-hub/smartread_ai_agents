import { GoogleGenAI } from "@google/genai";

export type CitationStyle = "default" | "human" | "natural";

export type SessionDoc = {
  session_id: string;
  filename: string;
  page_count: number;
  text: string;
  created_at: number;
};

type Store = Map<string, SessionDoc>;

function getStore(): Store {
  const g = globalThis as unknown as { __SMARTREAD_STORE__?: Store };
  if (!g.__SMARTREAD_STORE__) g.__SMARTREAD_STORE__ = new Map();
  return g.__SMARTREAD_STORE__;
}

export function saveSessionDoc(doc: SessionDoc) {
  getStore().set(doc.session_id, doc);
}

export function getSessionDoc(sessionId: string): SessionDoc | undefined {
  return getStore().get(sessionId);
}

export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum dikonfigurasi di environment server.");
  }
  return new GoogleGenAI({ apiKey });
}

export function jsonError(message: string, status = 500, extra?: Record<string, unknown>) {
  return Response.json({ error: message, ...extra }, { status });
}

export function safeJsonParse(text: string): unknown {
  try { return JSON.parse(text); } catch { return null; }
}

export function normalizeCitationStyle(value: unknown): CitationStyle {
  return value === "human" || value === "natural" || value === "default" ? value : "default";
}

/**
 * Urutan model cadangan Gemini. Model pertama yang sedang sibuk/gagal akan
 * diganti otomatis oleh model berikutnya dalam daftar ini.
 */
export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.8-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
] as const;

/**
 * Matikan retry internal SDK (default 5x dengan backoff) karena itu bisa
 * memakan waktu lama dan memicu timeout di serverless. Fallback/model hopping
 * ditangani oleh `generateWithFallback` di bawah.
 */
export const FAST_GEMINI_HTTP_OPTIONS = { retryOptions: { attempts: 1 } };

const RETRYABLE_STATUSES = new Set([404, 429, 503]);
const MAX_FALLBACK_DELAY_MS = 500;
const DEFAULT_FALLBACK_DELAY_MS = 150;

/** Error awal yang dilempar helper saat tidak ada satu pun model yang bisa dipakai. */
export class GeminiFallbackError extends Error {
  readonly status: number;
  readonly modelsTried: string[];
  readonly modelUsed?: string;
  readonly retryable: boolean;

  constructor(
    message: string,
    info: { status: number; modelsTried: string[]; modelUsed?: string; retryable: boolean }
  ) {
    super(message);
    this.name = "GeminiFallbackError";
    this.status = info.status;
    this.modelsTried = info.modelsTried;
    this.modelUsed = info.modelUsed;
    this.retryable = info.retryable;
  }
}

export type GenerateWithFallbackOptions = {
  /** Model yang dicoba lebih dulu, misalnya nilai GEMINI_MODEL dari env. */
  preferredModel?: string;
  /** Daftar model cadangan. Default: GEMINI_FALLBACK_MODELS. */
  models?: readonly string[];
  /** Jeda antar percobaan (ms). Dibatasi maksimal 500ms agar aman di Vercel. */
  delayMs?: number;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function parseStatus(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d{3}$/.test(value.trim())) return Number(value.trim());
  return undefined;
}

/** Ambil status HTTP dari ApiError/@google/genai maupun error standar. */
function getGeminiStatus(err: unknown, depth = 0): number | undefined {
  const rec = asRecord(err);
  if (!rec || depth > 2) return undefined;

  const direct = parseStatus(rec.status) ?? parseStatus(rec.code);
  if (direct) return direct;

  if (typeof rec.message === "string") {
    const parsed = safeJsonParse(rec.message);
    if (parsed && typeof parsed === "object") {
      const root = parsed as Record<string, unknown>;
      const inner = asRecord(root.error);
      const nested =
        (inner && (parseStatus(inner.code) ?? parseStatus(inner.status))) ??
        parseStatus(root.code) ??
        parseStatus(root.status);
      if (nested) return nested;
    }
    // Format umum: "[503 UNAVAILABLE] ...", "status: 429", "code 404", dll.
    const match = rec.message.match(/\b(?:status|code|http)\D{0,24}?(\d{3})\b/i);
    if (match) return Number(match[1]);
  }

  return getGeminiStatus(rec.cause, depth + 1);
}

function getCleanGeminiMessage(err: unknown): string {
  const rec = asRecord(err);
  if (!rec || typeof rec.message !== "string" || !rec.message.trim()) {
    return "Terjadi kesalahan saat memanggil Gemini.";
  }
  const raw = rec.message.trim();
  const parsed = safeJsonParse(raw);
  if (parsed && typeof parsed === "object") {
    const inner = asRecord((parsed as Record<string, unknown>).error);
    if (inner && typeof inner.message === "string" && inner.message.trim()) {
      return inner.message.trim();
    }
  }
  return raw.replace(/^\[GoogleGenerativeAI Error\]:\s*/i, "");
}

const BUSY_MESSAGE =
  "Semua model Gemini sedang sibuk atau tidak tersedia. Silakan coba lagi beberapa saat.";

/**
 * Jalankan pemanggilan Gemini dengan fallback otomatis ke model cadangan.
 *
 * `call` akan dipanggil ulang dengan nama model berbeda. Gunakan helper ini
 * untuk `generateContent` maupun `generateContentStream`, misalnya:
 *
 * const { result, modelUsed } = await generateWithFallback(
 *   (model) => ai.models.generateContent({ model, contents: prompt }),
 *   { preferredModel: process.env.GEMINI_MODEL }
 * );
 *
 * Status 503/429/404 memicu model berikutnya; status lain langsung dilempar
 * sebagai error agar tidak menyembunyikan masalah konfigurasi/request.
 */
export async function generateWithFallback<T>(
  call: (model: string) => Promise<T>,
  options: GenerateWithFallbackOptions = {}
): Promise<{ result: T; modelUsed: string }> {
  const models = [...(options.models?.length ? options.models : GEMINI_FALLBACK_MODELS)];

  const preferred = options.preferredModel?.trim();
  if (preferred) {
    const index = models.indexOf(preferred);
    if (index > 0) models.splice(index, 1);
    if (index !== 0) models.unshift(preferred);
  }

  const delayMs = Math.min(
    Math.max(options.delayMs ?? DEFAULT_FALLBACK_DELAY_MS, 0),
    MAX_FALLBACK_DELAY_MS
  );
  const tried: string[] = [];

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    tried.push(model);

    try {
      const result = await call(model);
      return { result, modelUsed: model };
    } catch (err) {
      const status = getGeminiStatus(err);
      const retryable = status !== undefined && RETRYABLE_STATUSES.has(status);
      const hasNext = i < models.length - 1;

      if (!hasNext || !retryable) {
        throw new GeminiFallbackError(
          retryable ? BUSY_MESSAGE : getCleanGeminiMessage(err),
          {
            status: retryable ? 503 : status ?? 500,
            modelsTried: tried,
            modelUsed: model,
            retryable,
          }
        );
      }

      if (delayMs > 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  // Guard: daftar model tidak mungkin kosong, tapi jaga-jaga agar TS puas.
  throw new GeminiFallbackError(BUSY_MESSAGE, {
    status: 503,
    modelsTried: tried,
    modelUsed: tried[tried.length - 1],
    retryable: true,
  });
}
