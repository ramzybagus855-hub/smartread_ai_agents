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
}

export interface ChatMetaEvent {
  session_id?: string;
  filename?: string;
  citation_style?: CitationStyle;
  style_source?: string;
  sources?: CitationSource[];
}

export interface ChatFinalEvent {
  text?: string;
  formatted_text_with_citations?: string;
  sources?: CitationSource[];
  citation_style?: CitationStyle;
  style_source?: string;
  session_id?: string;
  filename?: string;
}

function normalizeBaseUrl(baseUrl?: string): string {
  const raw = (baseUrl || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").trim();
  return raw.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  return normalizeBaseUrl();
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

export async function checkBackendHealth(baseUrl?: string): Promise<BackendHealthStatus> {
  // Selalu cek health endpoint internal Next.js (relative path) agar status
  // tetap "Online" di Vercel tanpa bergantung pada NEXT_PUBLIC_API_URL.
  void baseUrl;
  const apiBase = "/api";
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    if (!res.ok) {
      return { connected: false, baseUrl: apiBase, error: `HTTP ${res.status}` };
    }
    const data = asRecord(await res.json());
    const ok = data.ok === true || data.status === "healthy" || data.connected === true;
    return {
      connected: ok,
      baseUrl: apiBase,
      model: typeof data.model === "string" ? data.model : undefined,
      service: typeof data.service === "string" ? data.service : undefined,
      citationStyles: Array.isArray(data.supported_citation_styles)
        ? data.supported_citation_styles.filter((x): x is string => typeof x === "string")
        : undefined,
      error: ok ? undefined : "Respons health tidak valid.",
    };
  } catch (err) {
    return {
      connected: false,
      baseUrl: apiBase,
      error: err instanceof Error ? err.message : "Tidak dapat terhubung ke backend.",
    };
  }
}

export async function ingestDocument(params: {
  file: File;
  sessionId?: string;
  baseUrl?: string;
}): Promise<IngestResult> {
  const apiBase = normalizeBaseUrl(params.baseUrl);
  const form = new FormData();
  form.append("file", params.file);
  if (params.sessionId) form.append("session_id", params.sessionId);

  const res = await fetch(`${apiBase}/api/ingest`, { method: "POST", body: form });
  const data = asRecord(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error((typeof data.detail === "string" && data.detail) || `Gagal ingest (${res.status})`);
  }
  return {
    session_id: String(data.session_id || ""),
    filename: String(data.filename || params.file.name),
    page_count: Number(data.page_count || 0),
    chunk_count: Number(data.chunk_count || 0),
    message: typeof data.message === "string" ? data.message : undefined,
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
    text: typeof data.text === "string" ? data.text : undefined,
    formatted_text_with_citations:
      typeof data.formatted_text_with_citations === "string" ? data.formatted_text_with_citations : undefined,
    sources: asSources(data.sources),
    citation_style: asCitationStyle(data.citation_style),
    style_source: typeof data.style_source === "string" ? data.style_source : undefined,
    session_id: typeof data.session_id === "string" ? data.session_id : undefined,
    filename: typeof data.filename === "string" ? data.filename : undefined,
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
  const apiBase = normalizeBaseUrl(params.baseUrl);
  const res = await fetch(`${apiBase}/api/chat`, {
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
    const err = asRecord(await res.json().catch(() => ({})));
    throw new Error((typeof err.detail === "string" && err.detail) || `HTTP ${res.status}`);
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
          throw new Error(typeof data.error === "string" ? data.error : "Terjadi kesalahan pada backend.");
        }
      }
    }

    if (!finalSeen) {
      params.onFinal?.({});
    }
  } catch (err) {
    // Ensure the underlying stream is closed when aborted or on unexpected errors.
    if (params.signal?.aborted) {
      try { await reader.cancel(); } catch { /* noop */ }
    }
    throw err;
  }
}
