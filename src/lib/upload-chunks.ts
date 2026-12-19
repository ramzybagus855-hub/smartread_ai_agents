export const UPLOAD_CHUNK_GRANULARITY_BYTES = 8 * 1024 * 1024;
export const UPLOAD_CHUNK_BYTES = UPLOAD_CHUNK_GRANULARITY_BYTES;

export interface UploadChunkSpan {
  offset: number;
  length: number;
  end: number;
  isFinal: boolean;
}

export function alignUploadChunkBytes(chunkBytes: number, granularityBytes: number): number {
  if (!Number.isFinite(chunkBytes) || chunkBytes <= 0) {
    throw new Error("Ukuran potongan tidak valid.");
  }
  if (!Number.isFinite(granularityBytes) || granularityBytes < 1) {
    throw new Error("Granularitas potongan tidak valid.");
  }
  const granularity = Math.floor(granularityBytes);
  const aligned = Math.floor(chunkBytes / granularity) * granularity;
  return aligned > 0 ? aligned : granularity;
}

/**
 * Split a file into sequential upload spans whose non-final chunks are multiples
 * of Gemini's upload chunk granularity. The browser sends these spans directly
 * to Gemini, bypassing the platform request body limit.
 */
export function planUploadChunks(
  totalBytes: number,
  chunkBytes: number = UPLOAD_CHUNK_BYTES,
  granularityBytes: number = UPLOAD_CHUNK_GRANULARITY_BYTES
): UploadChunkSpan[] {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return [];
  const alignedChunkBytes = alignUploadChunkBytes(chunkBytes, granularityBytes);
  const spans: UploadChunkSpan[] = [];
  for (let offset = 0; offset < totalBytes; offset += alignedChunkBytes) {
    const end = Math.min(offset + alignedChunkBytes, totalBytes);
    spans.push({ offset, length: end - offset, end, isFinal: end >= totalBytes });
  }
  return spans;
}

const GEMINI_UPLOAD_HOST = "generativelanguage.googleapis.com";

/**
 * Validate Gemini upload session URLs before handing them to the browser.
 */
export function isAllowedGeminiUploadUrl(raw: string): boolean {
  if (typeof raw !== "string" || !raw.trim()) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.hostname !== GEMINI_UPLOAD_HOST) return false;
  if (url.port && url.port !== "443") return false;
  if (url.username || url.password) return false;
  if (url.searchParams.has("key") || url.searchParams.has("api_key")) return false;
  return url.pathname.startsWith("/upload/");
}
