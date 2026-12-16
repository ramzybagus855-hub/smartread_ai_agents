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
 * Daftar model yang dicoba berurutan. Setiap kegagalan dicatat lengkap agar
 * penyebabnya (quota/model tidak ada/kunci invalid/server sibuk) bisa dilihat.
 */
export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
] as const;

/**
 * Matikan retry internal SDK (default 5x dengan backoff) karena itu bisa
 * memakan waktu lama dan memicu timeout di serverless.
 */
export const FAST_GEMINI_HTTP_OPTIONS = { retryOptions: { attempts: 1 } };

const RETRYABLE_STATUSES = new Set([404, 429, 503]);
const MAX_FALLBACK_DELAY_MS = 500;
const DEFAULT_FALLBACK_DELAY_MS = 150;

const STATUS_TEXT_BY_CODE: Record<number, string> = {
  400: "INVALID_ARGUMENT",
  401: "UNAUTHENTICATED",
  403: "PERMISSION_DENIED",
  404: "NOT_FOUND",
  429: "RESOURCE_EXHAUSTED",
  500: "INTERNAL",
  502: "BAD_GATEWAY",
  503: "UNAVAILABLE",
  504: "DEADLINE_EXCEEDED",
};

/** Rincian kegagalan satu model, diambil apa adanya dari Gemini SDK. */
export type GeminiAttemptError = {
  model: string;
  /** Kode HTTP dari ApiError (null jika error bukan berasal dari HTTP). */
  status: number | null;
  /** Status Gemini SDK, mis. RESOURCE_EXHAUSTED / NOT_FOUND / UNAVAILABLE. */
  statusText: string | null;
  /** Pesan error yang sudah dirapikan (diambil dari payload error SDK). */
  message: string;
  /** Pesan error asli apa adanya dari SDK (biasanya JSON). */
  raw: string;
};

/** Error yang dilempar helper jika semua model gagal. Bisa dibaca client. */
export class GeminiFallbackError extends Error {
  readonly status: number;
  readonly modelsTried: string[];
  readonly errors: GeminiAttemptError[];
  readonly modelUsed?: string;
  readonly retryable: boolean;

  constructor(
    message: string,
    info: {
      status: number;
      modelsTried: string[];
      errors: GeminiAttemptError[];
      modelUsed?: string;
      retryable: boolean;
    }
  ) {
    super(message);
    this.name = "GeminiFallbackError";
    this.status = info.status;
    this.modelsTried = info.modelsTried;
    this.errors = info.errors;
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

function isStatusText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && !/^\d+$/.test(value.trim());
}

/** Ekstrak status + pesan asli dari ApiError/@google/genai maupun error standar. */
function describeGeminiError(err: unknown): Omit<GeminiAttemptError, "model"> {
  const rec = asRecord(err);
  const raw =
    rec && typeof rec.message === "string" && rec.message.trim()
      ? rec.message.trim()
      : typeof err === "string" && err.trim()
      ? err.trim()
      : "Error tanpa pesan dari Gemini SDK.";

  let status: number | null = null;
  let statusText: string | null = null;
  let message = raw.replace(/^\[GoogleGenerativeAI Error\]:\s*/i, "");

  const parsed = safeJsonParse(raw);
  if (parsed && typeof parsed === "object") {
    const root = parsed as Record<string, unknown>;
    const inner = asRecord(root.error) ?? root;
    status = parseStatus(inner.code) ?? parseStatus(inner.status) ?? null;
    if (isStatusText(inner.status)) statusText = inner.status.trim().toUpperCase();
    if (typeof inner.message === "string" && inner.message.trim()) {
      message = inner.message.trim();
    }
  }

  if (rec) {
    status = parseStatus(rec.status) ?? parseStatus(rec.code) ?? status;
    if (!statusText) {
      for (const candidate of [rec.status, rec.code]) {
        if (isStatusText(candidate)) {
          statusText = candidate.trim().toUpperCase();
          break;
        }
      }
    }
  }

  if (status === null) {
    // Format umum: "[503 UNAVAILABLE] ...", "status: 429", "code 404", dll.
    const match = raw.match(/\b(?:status|code|http)\D{0,24}?(\d{3})\b/i);
    if (match) status = Number(match[1]);
  }
  if (!statusText) {
    const match = raw.match(/\b(?:status|reason)\D{0,12}?:\s*([A-Za-z][A-Z0-9_]{3,})/);
    statusText = match ? match[1].toUpperCase() : status !== null ? STATUS_TEXT_BY_CODE[status] ?? null : null;
  }

  return { status, statusText, message, raw };
}

const ALL_MODELS_FAILED_MESSAGE =
  "Semua model Gemini gagal. Lihat detail error per model pada field 'errors'.";

/**
 * Jalankan pemanggilan Gemini ke semua model secara berurutan sampai ada yang
 * berhasil. Setiap kegagalan disimpan di `errors`; jika semuanya gagal, error
 * dilempar dengan rincian tersebut dan HTTP status 502/503.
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
  const errors: GeminiAttemptError[] = [];

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    tried.push(model);

    try {
      const result = await call(model);
      return { result, modelUsed: model };
    } catch (err) {
      errors.push({ model, ...describeGeminiError(err) });
      if (delayMs > 0 && i < models.length - 1) {
        await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  const allBusy =
    errors.length > 0 &&
    errors.every((e) => e.status !== null && RETRYABLE_STATUSES.has(e.status));

  throw new GeminiFallbackError(ALL_MODELS_FAILED_MESSAGE, {
    status: allBusy ? 503 : 502,
    modelsTried: tried,
    errors,
    modelUsed: tried[tried.length - 1],
    retryable: allBusy,
  });
}
