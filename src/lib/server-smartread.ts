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
    throw new Error("GEMINI_API_KEY belum dikonfigurasi di Environment Variables Vercel.");
  }
  return new GoogleGenAI({ apiKey });
}

export function jsonError(message: string, status = 500, extra?: Record<string, unknown>) {
  return Response.json({ ok: false, error: message, ...extra }, { status });
}

export function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function normalizeCitationStyle(value: unknown): CitationStyle {
  return value === "human" || value === "natural" || value === "default" ? value : "default";
}

/** Urutan model fallback (prioritas). */
export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
] as const;

/** Matikan retry internal SDK agar kontrol retry ada di kita. */
export const FAST_GEMINI_HTTP_OPTIONS = { retryOptions: { attempts: 1 } };

const RETRY_DELAY_MS = 500; // jeda 500ms untuk 429/503
const TIMEOUT_MS = 55000; // realistis, di bawah maxDuration route (60s)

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

export type GeminiAttemptError = {
  model: string;
  status: number | null;
  statusText: string | null;
  message: string;
  raw: string;
};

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
  preferredModel?: string;
  models?: readonly string[];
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
    const match = raw.match(/\b(?:status|code|http)\D{0,24}?(\d{3})\b/i);
    if (match) status = Number(match[1]);
  }
  if (!statusText) {
    const match = raw.match(/\b(?:status|reason)\D{0,12}?:\s*([A-Za-z][A-Z0-9_]{3,})/);
    statusText = match ? match[1].toUpperCase() : status !== null ? (STATUS_TEXT_BY_CODE[status] ?? null) : null;
  }

  return { status, statusText, message, raw };
}



function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function isTimeoutLike(err: unknown): boolean {
  const rec = asRecord(err);
  const msg = (typeof err === "string" ? err : rec && typeof rec.message === "string" ? rec.message : "").toLowerCase();
  return msg.includes("timeout") || msg.includes("timed out") || msg.includes("deadline exceeded") || msg.includes("aborted");
}

function friendlyModelFailure(errors: GeminiAttemptError[]): string {
  if (errors.length === 0) return "Gagal memproses permintaan AI.";
  const last = errors[errors.length - 1];
  if (last.status === 429) {
    return "Layanan AI sedang sibuk (batas permintaan tercapai). Coba lagi sebentar lagi.";
  }
  if (last.status === 503) {
    return "Layanan AI sedang padat. Sistem sudah mencoba beberapa model, silakan coba lagi sesaat lagi.";
  }
  if (last.status === 401 || last.status === 403) {
    return "Kunci API Gemini tidak valid atau tidak memiliki akses. Periksa konfigurasi GEMINI_API_KEY di server.";
  }
  if (last.status === 400) {
    return "Permintaan ke AI ditolak. Pastikan file PDF valid dan tidak rusak.";
  }
  return `Semua model AI gagal memproses permintaan ini. Detail: ${errors.map((e) => `${e.model} [${e.status ?? "ERR"}]: ${e.message}`).join(" | ")}`;
}

export async function generateWithFallback<T>(
  call: (model: string) => Promise<T>,
  options: GenerateWithFallbackOptions = {}
): Promise<{ result: T; modelUsed: string; errors: GeminiAttemptError[]; details: string[] }> {
  const models = [...(options.models?.length ? options.models : GEMINI_FALLBACK_MODELS)];
  const preferred = options.preferredModel?.trim();
  if (preferred) {
    const index = models.indexOf(preferred);
    if (index > 0) models.splice(index, 1);
    if (index !== 0) models.unshift(preferred);
  }

  const tried: string[] = [];
  const errors: GeminiAttemptError[] = [];

  for (let mi = 0; mi < models.length; mi++) {
    const model = models[mi];
    tried.push(model);

    // attempt 0,1 => retry max 1x for 429/503 (no aggressive client timeout; rely on maxDuration)
    for (let attempt = 0; attempt <= 1; attempt++) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Request timeout after ${TIMEOUT_MS}ms`)), TIMEOUT_MS)
        );
        const result = await Promise.race([call(model), timeoutPromise]);
        const details = errors.map((e) => `${e.model}: [${e.status ?? "ERR"}] ${e.message}`);
        return { result, modelUsed: model, errors, details };
      } catch (err) {
        const isTimeout = isTimeoutLike(err);
        const described = isTimeout
          ? { status: 504 as number | null, statusText: "TIMEOUT", message: `Request timeout (${Math.round(TIMEOUT_MS / 1000)}s)`, raw: "timeout" }
          : describeGeminiError(err);
        const entry: GeminiAttemptError = { model, ...described };
        errors.push(entry);

        // timeout: pindah ke model berikutnya
        if (isTimeout) break;

        const status = described.status;
        // 404 or 400: langsung lompat ke model berikutnya tanpa retry
        if (status === 404 || status === 400) break;
        // 429 or 503: retry maksimal 1x dengan jeda 500ms, lalu pindah
        if ((status === 429 || status === 503) && attempt < 1) {
          await delay(RETRY_DELAY_MS);
          continue;
        }
        // other errors: pindah ke model berikutnya
        break;
      }
    }
  }

  const allBusy =
    errors.length > 0 && errors.every((e) => e.status !== null && (e.status === 429 || e.status === 503));
  const details = errors.map((e) => `${e.model}: [${e.status ?? "ERR"}] ${e.message}`);

  throw new GeminiFallbackError(friendlyModelFailure(errors), {
    status: allBusy ? 503 : 502,
    modelsTried: tried,
    errors: errors,
    modelUsed: tried[tried.length - 1],
    retryable: allBusy,
  });
}

export const SMARTREAD_SYSTEM_INSTRUCTION = [
  "Kamu adalah SmartRead, asisten analisis dokumen PDF yang akurat dan profesional.",
  "ATURAN WAJIB:",
  "1. Jawab HANYA berdasarkan isi dokumen yang diberikan. Jangan mengarang informasi di luar dokumen.",
  "2. Jika informasi tidak ditemukan di dokumen, tulis dengan jujur: \"Informasi ini tidak ditemukan dalam dokumen.\"",
  "3. Sertakan sitasi/rujukan bagian yang jelas untuk setiap poin penting (contoh: [Halaman 2], [Bagian: Pendahuluan], atau kutipan singkat sumber). Jika nomor halaman tidak pasti, tulis [Halaman tidak disebutkan] dan sebutkan nama bagian/kalimat rujukan.",
  "4. Gunakan bahasa Indonesia yang jelas, ringkas, dan mudah dipahami.",
  "5. Format output WAJIB Markdown yang rapi dan terstruktur dengan heading ## atau ###.",
  "6. Struktur output WAJIB menggunakan heading berikut (gunakan persis):",
  "## Ringkasan Eksekutif",
  "## Poin-Poin Utama",
  "## Analisis & Detail Penting",
  "## Sitasi & Referensi",
  "7. Pada bagian Poin-Poin Utama, gunakan bullet list.",
  "8. Pada bagian Sitasi & Referensi, cantumkan daftar rujukan yang dipakai.",
].join("\n");

export function buildAnalysisPrompt(params: {
  filename: string;
  docText?: string;
  userInstruction?: string;
  citationStyle: CitationStyle;
}): string {
  const style =
    params.citationStyle === "human"
      ? "Gaya bahasa: hangat, jelas, dan mudah dipahami orang awam."
      : params.citationStyle === "natural"
        ? "Gaya bahasa: mengalir, lugas, dan profesional."
        : "Gaya bahasa: ringkas, terstruktur, dan langsung ke inti.";

  const instruction = params.userInstruction?.trim() || "Analisis dokumen ini secara menyeluruh dan berikan ringkasan yang berguna.";

  const parts = [
    SMARTREAD_SYSTEM_INSTRUCTION,
    "",
    style,
    "",
    `Nama dokumen: ${params.filename}`,
    `Instruksi pengguna: ${instruction}`,
  ];

  if (params.docText && params.docText.trim()) {
    const maxChars = 120_000;
    const docText = params.docText.length > maxChars ? params.docText.slice(0, maxChars) + "\n\n[Dokumen dipotong karena batas konteks]" : params.docText;
    parts.push("", "=== ISI DOKUMEN ===", docText);
  }

  parts.push("", "Hasil analisis (Markdown terstruktur):");
  return parts.join("\n");
}

export function isPdfFile(file: File): boolean {
  const name = (file.name || "").toLowerCase();
  return file.type === "application/pdf" || name.endsWith(".pdf");
}

export function makeSessionId() {
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function countPagesFromText(text: string): number {
  const ff = (text.match(/\f/g) || []).length;
  return Math.max(1, ff ? ff + 1 : 1);
}

