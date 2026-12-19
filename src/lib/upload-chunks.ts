export const UPLOAD_CHUNK_BYTES = 2 * 1024 * 1024;

export interface UploadChunkSpan {
  offset: number;
  length: number;
  end: number;
  isFinal: boolean;
}

/**
 * Split a file of `totalBytes` into sequential upload spans. Each span is small
 * enough that its base64 JSON body stays well below Vercel's 4.5 MB request cap.
 */
export function planUploadChunks(
  totalBytes: number,
  chunkBytes: number = UPLOAD_CHUNK_BYTES
): UploadChunkSpan[] {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return [];
  if (!Number.isFinite(chunkBytes) || chunkBytes <= 0) {
    throw new Error("Ukuran potongan tidak valid.");
  }
  const spans: UploadChunkSpan[] = [];
  for (let offset = 0; offset < totalBytes; offset += chunkBytes) {
    const end = Math.min(offset + chunkBytes, totalBytes);
    spans.push({ offset, length: end - offset, end, isFinal: end >= totalBytes });
  }
  return spans;
}

const GEMINI_UPLOAD_HOST = "generativelanguage.googleapis.com";

/**
 * Only forward chunk relay requests to Gemini's resumable upload endpoint to
 * avoid turning /api/upload into an open proxy.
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
  return url.pathname.startsWith("/upload/");
}
