import { NextRequest } from "next/server";
import {
  getGeminiClient,
  isPdfFile,
  jsonError,
  makeSessionId,
  redactSecrets,
} from "@/lib/server-smartread";
import { UPLOAD_CHUNK_GRANULARITY_BYTES, isAllowedGeminiUploadUrl } from "@/lib/upload-chunks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_INLINE_BYTES = 3 * 1024 * 1024; // <= 3MB use direct multipart->base64 inline
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // max supported
const GEMINI_START_TIMEOUT_MS = 25_000;
const SAFE_GEMINI_FILE_NAME = /^files\/[A-Za-z0-9._-]+$/;

class UploadRouteError extends Error {
  readonly status: number;
  readonly stage: string;

  constructor(message: string, status = 500, stage = "upload") {
    super(message);
    this.name = "UploadRouteError";
    this.status = status;
    this.stage = stage;
  }
}

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new UploadRouteError(
      "GEMINI_API_KEY belum dikonfigurasi di environment server.",
      500,
      "validate_env"
    );
  }
  return key;
}

function normalizePdfFilename(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const base = raw.trim().replace(/^.*[\\/]/, "");
  if (!base || base.length > 200) return null;
  if (/[\u0000-\u001f\u007f]/.test(base)) return null;
  if (!base.toLowerCase().endsWith(".pdf")) return null;
  return base;
}

function normalizePdfMime(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === "") return "application/pdf";
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (!value || value === "application/pdf" || value === "application/x-pdf") {
    return "application/pdf";
  }
  return null;
}

function summarizeGeminiError(raw: string): string {
  const safe = redactSecrets(raw || "").trim();
  if (!safe) return "";
  try {
    const parsed = JSON.parse(safe) as unknown;
    if (parsed && typeof parsed === "object") {
      const root = parsed as Record<string, unknown>;
      const errorObj =
        root.error && typeof root.error === "object"
          ? (root.error as Record<string, unknown>)
          : root;
      if (typeof errorObj.message === "string" && errorObj.message.trim()) {
        return redactSecrets(errorObj.message.trim()).slice(0, 300);
      }
    }
  } catch {
    // Fall through to plain text cleanup for non-JSON responses.
  }
  return safe.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
}

function getUploadOrigin(req: NextRequest): string | null {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const requestHost = forwardedHost || req.headers.get("host") || req.nextUrl.host;
  const rawOrigin = req.headers.get("origin");

  if (!rawOrigin) return req.nextUrl.origin;

  try {
    const origin = new URL(rawOrigin);
    if (origin.protocol !== "https:" && origin.protocol !== "http:") return null;
    if (origin.host !== requestHost) return null;
    return origin.origin;
  } catch {
    return null;
  }
}

/**
 * Start a Gemini resumable upload session for browser-direct chunk uploads.
 * The browser Origin is forwarded so Gemini grants CORS for subsequent chunks.
 * The API key stays server-side and never enters the returned upload URL.
 */
async function startResumableUpload(params: {
  filename: string;
  mimeType: string;
  size: number;
  origin: string;
}) {
  const key = getApiKey();
  const metadata = JSON.stringify({ file: { display_name: params.filename } });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_START_TIMEOUT_MS);

  let startRes: Response;
  try {
    startRes = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
      method: "POST",
      headers: {
        "x-goog-api-key": key,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(params.size),
        "X-Goog-Upload-Header-Content-Type": params.mimeType,
        "Content-Type": "application/json",
        Origin: params.origin,
      },
      body: metadata,
      signal: controller.signal,
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    console.error("[api/upload] start_resumable network failure", {
      stage: "gemini_start",
      timedOut,
    });
    throw new UploadRouteError(
      timedOut
        ? "Gemini terlalu lama merespons saat memulai upload. Coba lagi."
        : "Tidak dapat terhubung ke Gemini untuk memulai upload. Coba lagi.",
      502,
      "gemini_start"
    );
  } finally {
    clearTimeout(timer);
  }

  if (!startRes.ok) {
    const detail = await startRes.text().catch(() => "");
    const summary = summarizeGeminiError(detail);
    console.error("[api/upload] Gemini rejected start_resumable", {
      stage: "gemini_start",
      status: startRes.status,
      message: summary,
    });
    throw new UploadRouteError(
      summary
        ? `Gagal memulai upload Gemini (${startRes.status}). ${summary}`
        : `Gagal memulai upload Gemini (${startRes.status}).`,
      502,
      "gemini_start"
    );
  }

  const uploadUrl = startRes.headers.get("x-goog-upload-url") || "";
  if (!uploadUrl) {
    console.error("[api/upload] Gemini did not return an upload URL", {
      stage: "gemini_start",
    });
    throw new UploadRouteError("Gemini tidak mengembalikan upload URL.", 502, "gemini_start");
  }
  if (!isAllowedGeminiUploadUrl(uploadUrl)) {
    console.error("[api/upload] rejected unsafe Gemini upload URL", {
      stage: "validate_upload_url",
    });
    throw new UploadRouteError(
      "Gemini mengembalikan URL upload yang tidak aman.",
      500,
      "validate_upload_url"
    );
  }

  const granularityHeader = Number(startRes.headers.get("x-goog-upload-chunk-granularity"));
  const chunkGranularity =
    Number.isInteger(granularityHeader) && granularityHeader > 0
      ? granularityHeader
      : UPLOAD_CHUNK_GRANULARITY_BYTES;
  return { uploadUrl, chunkGranularity };
}

async function getFileStatus(fileName: string) {
  try {
    const ai = getGeminiClient();
    const info = await ai.files.get({ name: fileName });
    return {
      name: info.name || fileName,
      uri: info.uri || "",
      mimeType: info.mimeType || "application/pdf",
      state: String((info as { state?: unknown }).state || "UNKNOWN"),
    };
  } catch (err) {
    if (err instanceof UploadRouteError) throw err;
    const raw = err instanceof Error ? err.message : "";
    console.error("[api/upload] failed to get Gemini file status", {
      stage: "file_status",
      message: summarizeGeminiError(raw),
    });
    throw new UploadRouteError("Gagal memeriksa status file di Gemini. Coba lagi.", 502, "file_status");
  }
}

export async function POST(req: NextRequest) {
  let stage = "parse_request";
  try {
    const contentType = req.headers.get("content-type") || "";

    // --- JSON actions: start resumable / status / inline ---
    if (contentType.includes("application/json")) {
      stage = "parse_json";
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return jsonError("Body JSON tidak valid.", 400, { stage });
      }

      const action = typeof body.action === "string" ? body.action.trim() : "";

      if (action === "start_resumable") {
        stage = "validate_input";
        const filename = normalizePdfFilename(body.filename);
        if (!filename) {
          return jsonError("Nama file harus berupa file PDF (.pdf) yang valid.", 400, { stage });
        }
        const mimeType = normalizePdfMime(body.mimeType);
        if (!mimeType) {
          return jsonError("Hanya file PDF yang diizinkan.", 400, { stage });
        }
        const size = body.size;
        if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) {
          return jsonError("Ukuran file tidak valid.", 400, { stage });
        }
        if (size > MAX_UPLOAD_BYTES) {
          return jsonError("Ukuran file melebihi batas 20 MB.", 413, { stage });
        }

        const origin = getUploadOrigin(req);
        if (!origin) {
          return jsonError("Origin permintaan tidak valid.", 403, { stage: "start_resumable" });
        }

        stage = "gemini_start";
        const { uploadUrl, chunkGranularity } = await startResumableUpload({
          filename,
          mimeType,
          size,
          origin,
        });
        return Response.json({
          ok: true,
          mode: "resumable",
          uploadUrl,
          chunkGranularity,
          filename,
          mimeType,
          size,
          session_id: makeSessionId(),
        });
      }

      if (action === "status") {
        stage = "validate_input";
        const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
        if (!fileName) return jsonError("fileName wajib diisi.", 400, { stage });
        if (!SAFE_GEMINI_FILE_NAME.test(fileName)) {
          return jsonError("Format fileName Gemini tidak valid.", 400, { stage });
        }
        stage = "file_status";
        const status = await getFileStatus(fileName);
        return Response.json({ ok: true, ...status });
      }

      if (action && action !== "inline") {
        return jsonError("Aksi tidak dikenal.", 400, { stage: "validate_action" });
      }

      // JSON inline upload (small file as base64)
      stage = "validate_input";
      const filename = normalizePdfFilename(body.filename ?? "document.pdf");
      if (!filename) {
        return jsonError("Nama file harus berupa file PDF (.pdf) yang valid.", 400, { stage });
      }
      const mimeType = normalizePdfMime(body.mimeType);
      if (!mimeType) {
        return jsonError("Hanya file PDF yang diizinkan.", 400, { stage });
      }
      const fileBase64 = typeof body.fileBase64 === "string" ? body.fileBase64.trim() : "";
      if (!fileBase64) return jsonError("Aksi tidak dikenal atau fileBase64 kosong.", 400, { stage });
      if (!/^[A-Za-z0-9+/=\r\n]+$/.test(fileBase64)) {
        return jsonError("Data fileBase64 tidak valid.", 400, { stage });
      }
      const approxBytes = Math.floor((fileBase64.length * 3) / 4);
      if (approxBytes <= 0) return jsonError("File PDF kosong atau rusak.", 400, { stage });
      if (approxBytes > MAX_INLINE_BYTES) {
        return jsonError("File terlalu besar untuk inlineData (>3 MB). Gunakan alur resumable upload.", 413, {
          stage,
        });
      }
      return Response.json({
        ok: true,
        mode: "inline",
        filename,
        mimeType,
        size: approxBytes,
        fileBase64,
        session_id: makeSessionId(),
      });
    }

    // --- Multipart upload (small files direct to our server) ---
    if (contentType.includes("multipart/form-data")) {
      stage = "parse_form";
      const form = await req.formData().catch(() => null);
      if (!form) {
        return jsonError("Request upload tidak valid. Gunakan multipart/form-data.", 400, { stage });
      }

      const fileEntry = form.get("file");
      if (!(fileEntry instanceof File)) {
        return jsonError("File PDF wajib dikirim pada field 'file'.", 400, { stage });
      }
      if (!isPdfFile(fileEntry)) return jsonError("Hanya file PDF yang diizinkan.", 400, { stage });
      if (fileEntry.size <= 0) {
        return jsonError("File PDF kosong atau rusak. Silakan pilih file lain.", 400, { stage });
      }
      if (fileEntry.size > MAX_UPLOAD_BYTES) {
        return jsonError("Ukuran file melebihi batas 20 MB. Perkecil file lalu coba lagi.", 413, { stage });
      }

      const bytes = await fileEntry.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const filename = normalizePdfFilename(fileEntry.name) || "document.pdf";

      // <=3MB: return inline base64 (client sends as inlineData to analyze)
      if (fileEntry.size <= MAX_INLINE_BYTES) {
        return Response.json({
          ok: true,
          mode: "inline",
          filename,
          mimeType: "application/pdf",
          size: fileEntry.size,
          fileBase64: buffer.toString("base64"),
          session_id: makeSessionId(),
        });
      }

      // 3MB - 20MB: upload via Gemini File API server-side (works when not blocked by platform body limit)
      stage = "file_api_upload";
      const ai = getGeminiClient();
      const blob = new Blob([buffer], { type: "application/pdf" });
      const uploaded = await ai.files.upload({
        file: blob,
        config: { mimeType: "application/pdf", displayName: filename },
      });

      const fileUri = uploaded.uri || "";
      const fileName = uploaded.name || "";
      const mimeType = uploaded.mimeType || "application/pdf";
      if (!fileUri) {
        return jsonError("Gagal mengunggah file ke Gemini File API (URI kosong).", 502, { stage });
      }

      stage = "file_status";
      let state = String((uploaded as { state?: unknown }).state || "ACTIVE");
      if (fileName && state && state !== "ACTIVE") {
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r, 1000));
          try {
            const info = await ai.files.get({ name: fileName });
            state = String((info as { state?: unknown }).state || state);
            if (state === "ACTIVE") break;
            if (state === "FAILED") {
              return jsonError("Pemrosesan file di Gemini gagal. Coba unggah ulang PDF.", 502, { stage });
            }
          } catch {
            /* ignore transient status errors */
          }
        }
      }

      return Response.json({
        ok: true,
        mode: "file_api",
        filename,
        mimeType,
        size: fileEntry.size,
        fileUri,
        fileName,
        state,
        session_id: makeSessionId(),
      });
    }

    return jsonError("Format request tidak didukung. Gunakan multipart/form-data atau JSON.", 415, {
      stage: "validate_content_type",
    });
  } catch (err) {
    if (err instanceof UploadRouteError) {
      console.error("[api/upload] request failed", {
        stage: err.stage,
        status: err.status,
        message: redactSecrets(err.message),
      });
      return jsonError(err.message, err.status, { stage: err.stage });
    }
    const raw = err instanceof Error ? err.message : "Gagal mengunggah dokumen.";
    const safe = redactSecrets(raw).slice(0, 300);
    console.error("[api/upload] unhandled error", { stage, message: safe });
    return jsonError(safe || "Gagal mengunggah dokumen.", 500, { stage });
  }
}

export async function GET() {
  return Response.json({
    ok: true,
    service: "upload",
    message:
      "Endpoint upload aktif. JSON action=start_resumable lalu unggah byte langsung ke URL Gemini untuk file >3 MB (<=20 MB), atau multipart/form-data.",
    limits: { inlineMaxBytes: MAX_INLINE_BYTES, uploadMaxBytes: MAX_UPLOAD_BYTES },
  });
}
