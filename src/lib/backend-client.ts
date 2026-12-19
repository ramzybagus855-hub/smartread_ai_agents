"use client";

import {
  isAllowedGeminiUploadUrl,
  planUploadChunks,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_CHUNK_GRANULARITY_BYTES,
} from "@/lib/upload-chunks";

const HEALTH_TIMEOUT_MS = 12_000;
const START_UPLOAD_TIMEOUT_MS = 30_000;
const CHUNK_UPLOAD_TIMEOUT_MS = 90_000;
const ANALYZE_TIMEOUT_MS = 65_000;
const STATUS_TIMEOUT_MS = 15_000;
const ANALYZE_RETRY_DELAY_MS = 1_000;

class RequestTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TimeoutError";
  }
}

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  return (
    Boolean(signal?.aborted) ||
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  options?: { signal?: AbortSignal; timeoutMessage?: string }
): Promise<Response> {
  const outerSignal = options?.signal;
  if (outerSignal?.aborted) throw new DOMException("Aborted", "AbortError");

  const controller = new AbortController();
  let timedOut = false;
  const onOuterAbort = () => controller.abort();
  outerSignal?.addEventListener("abort", onOuterAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (outerSignal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (timedOut) {
      throw new RequestTimeoutError(
        options?.timeoutMessage ||
          "Permintaan terlalu lama tanpa respons. Periksa koneksi lalu coba lagi."
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener("abort", onOuterAbort);
  }
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function redactSecrets(text: string): string {
  return String(text || "")
    .replace(/([?&](?:key|api_key)=)[^&\s"'<>]+/gi, "$1[REDACTED]")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED]")
    .replace(/(x-goog-api-key["']?\s*[:=]\s*["']?)[^"'\s,}]+/gi, "$1[REDACTED]");
}

export type CitationStyle = "default" | "human" | "natural";

export interface CitationSource {
  id: string;
  page: number;
  excerpt: string;
  source_name?: string;
}

export interface BackendHealthStatus {
  connected: boolean;
  baseUrl: string;
  model?: string;
  service?: string;
  error?: string;
  citationStyles?: string[];
}

export interface IngestResult {
  session_id: string;
  filename: string;
  page_count: number;
  chunk_count: number;
  message?: string;
  modelUsed?: string;
  uploadMode?: string;
}

export interface AnalyzeResult {
  text: string;
  modelUsed?: string;
  session_id?: string | null;
  filename?: string;
  citation_style?: CitationStyle;
  sources?: CitationSource[];
}

export interface ChatMetaEvent {
  session_id?: string;
  filename?: string;
  citation_style?: CitationStyle;
  style_source?: string;
  sources?: CitationSource[];
}

export interface ChatFinalEvent {
  ok?: boolean;
  text?: string;
  formatted_text_with_citations?: string;
  sources?: CitationSource[];
  citation_style?: CitationStyle;
  style_source?: string;
  session_id?: string;
  filename?: string;
  modelUsed?: string;
}

export function getApiBaseUrl(): string {
  // Serverless/Vercel: selalu gunakan relative path.
  return "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function asCitationStyle(value: unknown): CitationStyle | undefined {
  return value === "human" || value === "natural" || value === "default" ? value : undefined;
}

function asSources(value: unknown): CitationSource[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const sources: CitationSource[] = [];
  for (const item of value) {
    const r = asRecord(item);
    const id = typeof r.id === "string" ? r.id : "";
    const page = typeof r.page === "number" ? r.page : Number(r.page);
    const excerpt = typeof r.excerpt === "string" ? r.excerpt : "";
    if (!id || !excerpt || !Number.isFinite(page)) continue;
    sources.push({
      id,
      page,
      excerpt,
      source_name: typeof r.source_name === "string" ? r.source_name : undefined,
    });
  }
  return sources;
}

async function readJsonSafe(res: Response): Promise<Record<string, unknown>> {
  return asRecord(await res.json().catch(() => ({})));
}

function formatGeminiUploadError(status: number, detail: string): string {
  const raw = redactSecrets(detail).trim();
  if (!raw) return `Gemini menolak potongan upload (${status}).`;
  let message = "";
  try {
    const parsed = asRecord(JSON.parse(raw));
    const errorObj = asRecord(parsed.error);
    if (typeof errorObj.message === "string" && errorObj.message.trim()) {
      message = errorObj.message.trim();
    }
  } catch {
    // Non-JSON body; fall back to the sanitized text snippet below.
  }
  if (!message) message = raw.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (!message) return `Gemini menolak potongan upload (${status}).`;
  return `Gemini menolak potongan upload (${status}). ${redactSecrets(message).slice(0, 300)}`;
}

function pickErrorMessage(data: Record<string, unknown>, fallback: string): string {
  const base =
    (typeof data.error === "string" && data.error) ||
    (typeof data.message === "string" && data.message) ||
    (typeof data.detail === "string" && data.detail) ||
    fallback;
  const stage = typeof data.stage === "string" ? data.stage : "";
  const details = Array.isArray(data.details)
    ? data.details.filter((x): x is string => typeof x === "string").slice(0, 6).join(" | ")
    : "";
  const suffix = [stage ? `stage=${stage}` : "", details].filter(Boolean).join(" — ");
  return suffix ? `${base} (${suffix})` : base;
}

export async function checkBackendHealth(baseUrl?: string): Promise<BackendHealthStatus> {
  void baseUrl;
  const apiBase = "/api";
  try {
    const res = await fetchWithTimeout(
      "/api/health",
      { cache: "no-store" },
      HEALTH_TIMEOUT_MS,
      { timeoutMessage: "Server kesehatan tidak merespons tepat waktu." }
    );
    const data = await readJsonSafe(res);
    const ok = res.ok && (data.ok === true || data.status === "healthy" || data.connected === true);
    return {
      connected: ok,
      baseUrl: apiBase,
      model: typeof data.model === "string" ? data.model : undefined,
      service: typeof data.service === "string" ? data.service : undefined,
      citationStyles: Array.isArray(data.supported_citation_styles)
        ? data.supported_citation_styles.filter((x): x is string => typeof x === "string")
        : undefined,
      error: ok ? undefined : pickErrorMessage(data, `Layanan belum siap (HTTP ${res.status}).`),
    };
  } catch (err) {
    return {
      connected: false,
      baseUrl: apiBase,
      error:
        err instanceof RequestTimeoutError
          ? err.message
          : "Tidak dapat terhubung ke server. Periksa koneksi lalu muat ulang halaman.",
    };
  }
}

export async function ingestDocument(params: {
  file: File;
  sessionId?: string;
  baseUrl?: string;
}): Promise<IngestResult> {
  void params.baseUrl;
  const form = new FormData();
  form.append("file", params.file);
  if (params.sessionId) form.append("session_id", params.sessionId);

  const res = await fetch("/api/ingest", { method: "POST", body: form });
  const data = await readJsonSafe(res);
  if (!res.ok) {
    throw new Error(pickErrorMessage(data, `Gagal memproses dokumen (${res.status}).`));
  }
  return {
    session_id: String(data.session_id || ""),
    filename: String(data.filename || params.file.name),
    page_count: Number(data.page_count || 0),
    chunk_count: Number(data.chunk_count || 0),
    message: typeof data.message === "string" ? data.message : undefined,
    modelUsed: typeof data.modelUsed === "string" ? data.modelUsed : undefined,
    uploadMode: typeof data.uploadMode === "string" ? data.uploadMode : undefined,
  };
}

export async function analyzeDocument(params: {
  message: string;
  sessionId?: string;
  fileUri?: string;
  fileBase64?: string;
  mimeType?: string;
  filename?: string;
  citationStyle: CitationStyle;
  signal?: AbortSignal;
}): Promise<AnalyzeResult> {
  const doRequest = async (): Promise<Response> => {
    return fetchWithTimeout(
      "/api/analyze",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: params.message,
          session_id: params.sessionId,
          fileUri: params.fileUri,
          fileBase64: params.fileBase64,
          mimeType: params.mimeType || "application/pdf",
          filename: params.filename,
          citation_style: params.citationStyle,
        }),
      },
      ANALYZE_TIMEOUT_MS,
      {
        signal: params.signal,
        timeoutMessage:
          "Analisis memakan waktu terlalu lama tanpa respons. Periksa koneksi lalu coba lagi.",
      }
    );
  };

  let res: Response;
  try {
    res = await doRequest();
    if (res.status === 504) {
      await waitWithAbort(ANALYZE_RETRY_DELAY_MS, params.signal);
      res = await doRequest();
    }
  } catch (err) {
    if (isAbortError(err, params.signal)) throw new DOMException("Aborted", "AbortError");
    if (err instanceof RequestTimeoutError) throw new Error(err.message);
    throw new Error("Gagal menghubungi server analisis. Periksa koneksi lalu coba lagi.");
  }

  const data = await readJsonSafe(res);
  if (!res.ok || data.ok === false) {
    if (res.status === 504) {
      throw new Error("Server terlalu lama memproses analisis (timeout). Coba lagi atau perkecil dokumen.");
    }
    throw new Error(pickErrorMessage(data, `Gagal menganalisis dokumen (${res.status}).`));
  }
  const text = String(data.text || data.formatted_text_with_citations || data.result || "").trim();
  if (!text) {
    if (Object.keys(data).length === 0) {
      throw new Error("Respons server kosong atau bukan JSON yang valid. Silakan coba lagi.");
    }
    throw new Error("Server tidak mengembalikan hasil analisis. Silakan coba lagi.");
  }
  return {
    text,
    modelUsed: typeof data.modelUsed === "string" ? data.modelUsed : undefined,
    session_id: typeof data.session_id === "string" ? data.session_id : (data.session_id === null ? null : undefined),
    filename: typeof data.filename === "string" ? data.filename : undefined,
    citation_style: asCitationStyle(data.citation_style),
    sources: asSources(data.sources) || [],
  };
}

export type UploadInfo =
  | { mode: "inline"; filename: string; mimeType: string; size: number; fileBase64: string; session_id?: string }
  | { mode: "file_api"; filename: string; mimeType: string; size: number; fileUri: string; fileName?: string; state?: string; session_id?: string }
  | {
      mode: "resumable";
      filename: string;
      mimeType: string;
      size: number;
      uploadUrl: string;
      chunkGranularity?: number;
      session_id?: string;
    };

function readBlobBase64(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

export async function startResumableUpload(params: { file: File; signal?: AbortSignal }): Promise<UploadInfo> {
  if (!params.file || params.file.size <= 0) {
    throw new Error("File PDF kosong atau rusak. Silakan pilih file lain.");
  }
  let res: Response;
  try {
    res = await fetchWithTimeout(
      "/api/upload",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start_resumable",
          filename: params.file.name,
          mimeType: params.file.type || "application/pdf",
          size: params.file.size,
        }),
      },
      START_UPLOAD_TIMEOUT_MS,
      {
        signal: params.signal,
        timeoutMessage: "Server terlalu lama memulai sesi upload. Periksa koneksi lalu coba lagi.",
      }
    );
  } catch (err) {
    if (isAbortError(err, params.signal)) throw new DOMException("Aborted", "AbortError");
    if (err instanceof RequestTimeoutError) throw new Error(err.message);
    throw new Error("Gagal menghubungi server untuk memulai unggahan. Periksa koneksi lalu coba lagi.");
  }
  const data = await readJsonSafe(res);
  if (!res.ok || data.ok === false) {
    throw new Error(pickErrorMessage(data, `Gagal memulai upload (${res.status}).`));
  }
  const uploadUrl = typeof data.uploadUrl === "string" ? data.uploadUrl : "";
  if (!isAllowedGeminiUploadUrl(uploadUrl)) {
    throw new Error("Server mengembalikan URL upload Gemini yang tidak valid atau tidak aman.");
  }
  const chunkGranularity = Number(data.chunkGranularity);
  return {
    mode: "resumable",
    filename: String(data.filename || params.file.name),
    mimeType: String(data.mimeType || "application/pdf"),
    size: Number(data.size || params.file.size),
    uploadUrl,
    chunkGranularity:
      Number.isInteger(chunkGranularity) && chunkGranularity > 0 ? chunkGranularity : undefined,
    session_id: typeof data.session_id === "string" ? data.session_id : undefined,
  };
}

export async function uploadLargeFileResumable(params: {
  file: File;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<{ fileUri: string; fileName?: string; mimeType: string; filename: string; size: number }> {
  const start = await startResumableUpload({ file: params.file, signal: params.signal });
  if (start.mode !== "resumable" || !start.uploadUrl) {
    throw new Error("Gagal memulai sesi upload resumable.");
  }
  if (!isAllowedGeminiUploadUrl(start.uploadUrl)) {
    throw new Error("URL upload Gemini tidak valid atau tidak aman.");
  }

  // Send file bytes straight from the browser to Gemini in chunks aligned to
  // Gemini's granularity (8 MiB). Only the upload session start goes via our server.
  // The browser sets Content-Length automatically from each Blob span.
  const totalSize = params.file.size;
  const granularity =
    start.chunkGranularity && start.chunkGranularity > 0
      ? start.chunkGranularity
      : UPLOAD_CHUNK_GRANULARITY_BYTES;
  const chunks = planUploadChunks(totalSize, UPLOAD_CHUNK_BYTES, granularity);
  if (!chunks.length) throw new Error("File PDF kosong atau rusak.");

  let finalData: Record<string, unknown> = {};

  for (let i = 0; i < chunks.length; i++) {
    const span = chunks[i];
    if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");

    let res: Response;
    try {
      res = await fetchWithTimeout(
        start.uploadUrl,
        {
          method: "POST",
          headers: {
            "X-Goog-Upload-Offset": String(span.offset),
            "X-Goog-Upload-Command": span.isFinal ? "upload, finalize" : "upload",
          },
          body: params.file.slice(span.offset, span.end),
        },
        CHUNK_UPLOAD_TIMEOUT_MS,
        {
          signal: params.signal,
          timeoutMessage: `Unggah bagian ${i + 1}/${chunks.length} terlalu lama. Periksa koneksi lalu coba lagi.`,
        }
      );
    } catch (err) {
      if (isAbortError(err, params.signal)) throw new DOMException("Aborted", "AbortError");
      if (err instanceof RequestTimeoutError) throw new Error(err.message);
      throw new Error(
        `Gagal menghubungi Gemini saat mengunggah bagian ${i + 1}/${chunks.length}. Periksa koneksi lalu coba lagi.`
      );
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(formatGeminiUploadError(res.status, detail));
    }

    if (span.isFinal) {
      const payload = await readJsonSafe(res);
      const payloadError = asRecord(payload.error);
      if (typeof payloadError.message === "string" && payloadError.message.trim()) {
        throw new Error(formatGeminiUploadError(res.status, JSON.stringify(payload)));
      }
      if (Object.keys(payload).length === 0) {
        throw new Error("Respons akhir upload Gemini kosong atau tidak valid. Coba unggah ulang.");
      }
      const file = asRecord(payload.file);
      finalData = {
        fileUri: typeof file.uri === "string" ? file.uri : "",
        fileName: typeof file.name === "string" ? file.name : "",
        mimeType: typeof file.mimeType === "string" && file.mimeType ? file.mimeType : "application/pdf",
        state: typeof file.state === "string" && file.state ? file.state : "ACTIVE",
      };
    } else {
      await res.text().catch(() => "");
      if (params.onProgress) {
        params.onProgress(Math.min(99, Math.round((span.end / totalSize) * 100)));
      }
    }
  }

  const fileUri = String(finalData.fileUri || "");
  const fileName = typeof finalData.fileName === "string" ? finalData.fileName : "";
  const mimeType = typeof finalData.mimeType === "string" && finalData.mimeType ? finalData.mimeType : "application/pdf";
  let state = typeof finalData.state === "string" && finalData.state ? finalData.state : "ACTIVE";
  if (!fileUri) throw new Error("Upload selesai tetapi URI file tidak ditemukan.");

  // Poll until ACTIVE if needed
  if (fileName && state !== "ACTIVE") {
    let active = false;
    for (let i = 0; i < 10; i++) {
      await waitWithAbort(1000, params.signal);
      let statusRes: Response;
      try {
        statusRes = await fetchWithTimeout(
          "/api/upload",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "status", fileName }),
          },
          STATUS_TIMEOUT_MS,
          {
            signal: params.signal,
            timeoutMessage: "Server terlalu lama memeriksa status file Gemini.",
          }
        );
      } catch (err) {
        if (isAbortError(err, params.signal)) throw new DOMException("Aborted", "AbortError");
        continue;
      }
      const statusData = await readJsonSafe(statusRes);
      const nextState = typeof statusData.state === "string" ? statusData.state : "";
      if (nextState) state = nextState;
      if (statusRes.ok && state === "ACTIVE") {
        active = true;
        break;
      }
      if (statusRes.ok && state === "FAILED") {
        throw new Error("Pemrosesan file di Gemini gagal. Coba unggah ulang PDF.");
      }
    }
    if (!active) {
      throw new Error(
        `File belum selesai diproses Gemini (status: ${state || "UNKNOWN"}). Tunggu sebentar lalu coba lagi.`
      );
    }
  }

  if (params.onProgress) params.onProgress(100);
  return { fileUri, fileName, mimeType, filename: params.file.name, size: params.file.size };
}

export async function uploadSmallFileInline(params: { file: File }): Promise<UploadInfo & { mode: "inline" }> {
  if (!params.file || params.file.size <= 0) {
    throw new Error("File PDF kosong atau rusak. Silakan pilih file lain.");
  }
  // Read as base64 on client to avoid multipart body limits issues on small files
  const base64 = await readBlobBase64(params.file);
  return {
    mode: "inline",
    filename: params.file.name,
    mimeType: params.file.type || "application/pdf",
    size: params.file.size,
    fileBase64: base64,
  };
}

function parseSseBlock(block: string): { event: string; data: Record<string, unknown> } | null {
  const lines = block.split(/\r?\n/);
  let event = "message";
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
  }
  if (!dataLines.length) return null;
  const raw = dataLines.join("\n");
  try {
    return { event, data: asRecord(JSON.parse(raw)) };
  } catch {
    return { event, data: { text: raw } };
  }
}

function toMetaEvent(data: Record<string, unknown>): ChatMetaEvent {
  return {
    session_id: typeof data.session_id === "string" ? data.session_id : undefined,
    filename: typeof data.filename === "string" ? data.filename : undefined,
    citation_style: asCitationStyle(data.citation_style),
    style_source: typeof data.style_source === "string" ? data.style_source : undefined,
    sources: asSources(data.sources),
  };
}

function toFinalEvent(data: Record<string, unknown>): ChatFinalEvent {
  return {
    ok: data.ok === true,
    text: typeof data.text === "string" ? data.text : undefined,
    formatted_text_with_citations:
      typeof data.formatted_text_with_citations === "string" ? data.formatted_text_with_citations : undefined,
    sources: asSources(data.sources),
    citation_style: asCitationStyle(data.citation_style),
    style_source: typeof data.style_source === "string" ? data.style_source : undefined,
    session_id: typeof data.session_id === "string" ? data.session_id : undefined,
    filename: typeof data.filename === "string" ? data.filename : undefined,
    modelUsed: typeof data.modelUsed === "string" ? data.modelUsed : undefined,
  };
}

export async function streamChat(params: {
  message: string;
  sessionId: string;
  citationStyle: CitationStyle;
  baseUrl?: string;
  signal?: AbortSignal;
  onStatus?: (status: string) => void;
  onMeta?: (meta: ChatMetaEvent) => void;
  onToken?: (chunk: string) => void;
  onFinal?: (payload: ChatFinalEvent) => void;
  onError?: (message: string) => void;
}): Promise<void> {
  void params.baseUrl;
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: params.message,
      session_id: params.sessionId,
      citation_style: params.citationStyle,
      stream: true,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    const err = await readJsonSafe(res);
    throw new Error(pickErrorMessage(err, `Gagal menghubungi server (HTTP ${res.status}).`));
  }
  if (!res.body) throw new Error("Respons stream kosong.");

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalSeen = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\n\n/);
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        const parsed = parseSseBlock(part);
        if (!parsed) continue;
        const { event, data } = parsed;
        if (event === "status" && typeof data.status === "string") params.onStatus?.(data.status);
        else if (event === "meta") params.onMeta?.(toMetaEvent(data));
        else if (event === "token" && typeof data.chunk === "string") params.onToken?.(data.chunk);
        else if (event === "final") {
          finalSeen = true;
          params.onFinal?.(toFinalEvent(data));
        } else if (event === "error") {
          throw new Error(pickErrorMessage(data, "Terjadi kesalahan pada server."));
        }
      }
    }

    if (!finalSeen) {
      params.onFinal?.({});
    }
  } catch (err) {
    if (params.signal?.aborted) {
      try {
        await reader.cancel();
      } catch {
        /* noop */
      }
    }
    throw err;
  }
}
