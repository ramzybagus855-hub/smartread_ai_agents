"use client";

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
    const res = await fetch("/api/health", { cache: "no-store" });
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
      error: err instanceof Error ? err.message : "Tidak dapat terhubung ke server.",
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
    return fetch("/api/analyze", {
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
      signal: params.signal,
    });
  };

  let res = await doRequest();
  if (res.status === 504) {
    await new Promise((r) => setTimeout(r, 1000));
    if (params.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    res = await doRequest();
  }
  const data = await readJsonSafe(res);
  if (!res.ok || data.ok === false) {
    throw new Error(pickErrorMessage(data, `Gagal menganalisis dokumen (${res.status}).`));
  }
  const text = String(data.text || data.formatted_text_with_citations || data.result || "");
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
  | { mode: "resumable"; filename: string; mimeType: string; size: number; uploadUrl: string; session_id?: string };

export async function startResumableUpload(params: { file: File }): Promise<UploadInfo> {
  const res = await fetch("/api/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "start_resumable",
      filename: params.file.name,
      mimeType: params.file.type || "application/pdf",
      size: params.file.size,
    }),
  });
  const data = await readJsonSafe(res);
  if (!res.ok || data.ok === false) {
    throw new Error(pickErrorMessage(data, `Gagal memulai upload (${res.status}).`));
  }
  return {
    mode: "resumable",
    filename: String(data.filename || params.file.name),
    mimeType: String(data.mimeType || "application/pdf"),
    size: Number(data.size || params.file.size),
    uploadUrl: String(data.uploadUrl || ""),
    session_id: typeof data.session_id === "string" ? data.session_id : undefined,
  };
}

export async function uploadLargeFileResumable(params: {
  file: File;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<{ fileUri: string; fileName?: string; mimeType: string; filename: string; size: number }> {
  const start = await startResumableUpload({ file: params.file });
  if (start.mode !== "resumable" || !start.uploadUrl) {
    throw new Error("Gagal memulai sesi upload resumable.");
  }

  // Upload bytes directly to Gemini (bypasses Vercel body limit)
  const uploadRes = await fetch(start.uploadUrl, {
    method: "POST",
    headers: {
      "Content-Type": params.file.type || "application/pdf",
      "X-Goog-Upload-Command": "upload, finalize",
      "X-Goog-Upload-Offset": "0",
    },
    body: params.file,
    signal: params.signal,
  });

  if (params.onProgress) params.onProgress(100);

  const data = await readJsonSafe(uploadRes);
  if (!uploadRes.ok) {
    throw new Error(pickErrorMessage(data, `Gagal mengunggah file ke Gemini (${uploadRes.status}).`));
  }

  // Gemini returns { file: { uri, name, mimeType, state, ... } }
  const fileObj = asRecord(data.file);
  const fileUri = String(fileObj.uri || "");
  const fileName = String(fileObj.name || "");
  const mimeType = String(fileObj.mimeType || "application/pdf");
  const state = String(fileObj.state || "ACTIVE");

  if (!fileUri) {
    // Some responses nest differently; try top-level
    const altUri = typeof data.uri === "string" ? data.uri : "";
    if (!altUri) throw new Error("Upload berhasil tetapi URI file tidak ditemukan.");
    return { fileUri: altUri, fileName: typeof data.name === "string" ? data.name : undefined, mimeType, filename: params.file.name, size: params.file.size };
  }

  // Poll until ACTIVE if needed
  if (fileName && state && state !== "ACTIVE") {
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const statusRes = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", fileName }),
      });
      const statusData = await readJsonSafe(statusRes);
      if (statusRes.ok && statusData.state === "ACTIVE") break;
      if (statusRes.ok && statusData.state === "FAILED") {
        throw new Error("Pemrosesan file di Gemini gagal. Coba unggah ulang PDF.");
      }
    }
  }

  return { fileUri, fileName, mimeType, filename: params.file.name, size: params.file.size };
}

export async function uploadSmallFileInline(params: { file: File }): Promise<UploadInfo & { mode: "inline" }> {
  // Read as base64 on client to avoid multipart body limits issues on small files
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(params.file);
  });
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
