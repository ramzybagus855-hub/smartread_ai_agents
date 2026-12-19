import { NextRequest } from "next/server";
import { getGeminiClient, isPdfFile, jsonError, makeSessionId } from "@/lib/server-smartread";
import { isAllowedGeminiUploadUrl } from "@/lib/upload-chunks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_INLINE_BYTES = 3 * 1024 * 1024; // <= 3MB use direct multipart->base64 inline
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // max supported
const MAX_RELAY_CHUNK_BYTES = 3 * 1024 * 1024; // decoded bytes per relayed chunk (base64 JSON stays < 4.5 MB)

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY belum dikonfigurasi di environment server.");
  return key;
}

/**
 * Start a Gemini resumable upload session. Returns an upload URL that is then
 * fed small chunks via action=upload_chunk, so each request stays below
 * Vercel's 4.5 MB body limit and the browser never uploads to Google directly.
 */
async function startResumableUpload(params: { filename: string; mimeType: string; size: number }) {
  const key = getApiKey();
  const boundary = "smartread-boundary";
  const metadata = JSON.stringify({ file: { display_name: params.filename } });

  const startRes = await fetch(
    `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: {
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(params.size),
        "X-Goog-Upload-Header-Content-Type": params.mimeType,
        "Content-Type": "application/json",
      },
      body: metadata,
    }
  );

  if (!startRes.ok) {
    const txt = await startRes.text().catch(() => "");
    throw new Error(`Gagal memulai upload Gemini (${startRes.status}). ${txt.slice(0, 200)}`);
  }

  const uploadUrl = startRes.headers.get("x-goog-upload-url");
  if (!uploadUrl) {
    throw new Error("Gemini tidak mengembalikan upload URL.");
  }
  return { uploadUrl };
}

async function getFileStatus(fileName: string) {
  const ai = getGeminiClient();
  const info = await ai.files.get({ name: fileName });
  return {
    name: info.name || fileName,
    uri: info.uri || "",
    mimeType: info.mimeType || "application/pdf",
    state: String((info as { state?: unknown }).state || "UNKNOWN"),
  };
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    // --- JSON actions: start resumable / status ---
    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body) return jsonError("Body JSON tidak valid.", 400);

      const action = String(body.action || "");

      if (action === "start_resumable") {
        const filename = typeof body.filename === "string" && body.filename.trim() ? body.filename.trim() : "document.pdf";
        const mimeType = typeof body.mimeType === "string" && body.mimeType ? body.mimeType : "application/pdf";
        const size = Number(body.size || 0);
        if (!filename.toLowerCase().endsWith(".pdf") && mimeType !== "application/pdf") {
          return jsonError("Hanya file PDF yang diizinkan.", 400);
        }
        if (!Number.isFinite(size) || size <= 0) return jsonError("Ukuran file tidak valid.", 400);
        if (size > MAX_UPLOAD_BYTES) return jsonError("Ukuran file melebihi batas 20 MB.", 413);

        const { uploadUrl } = await startResumableUpload({ filename, mimeType: "application/pdf", size });
        return Response.json({
          ok: true,
          mode: "resumable",
          uploadUrl,
          filename,
          mimeType: "application/pdf",
          size,
          session_id: makeSessionId(),
        });
      }

      if (action === "upload_chunk") {
        const uploadUrl = typeof body.uploadUrl === "string" ? body.uploadUrl.trim() : "";
        if (!isAllowedGeminiUploadUrl(uploadUrl)) {
          return jsonError("URL upload tidak valid. Mulai ulang proses unggah.", 400, { stage: "upload_chunk" });
        }

        const offset = Number(body.offset);
        const totalSize = Number(body.totalSize);
        const chunkBase64 = typeof body.chunkBase64 === "string" ? body.chunkBase64.trim() : "";

        if (!Number.isInteger(totalSize) || totalSize <= 0) {
          return jsonError("Ukuran total file tidak valid.", 400, { stage: "upload_chunk" });
        }
        if (totalSize > MAX_UPLOAD_BYTES) {
          return jsonError("Ukuran file melebihi batas 20 MB.", 413, { stage: "upload_chunk" });
        }
        if (!Number.isInteger(offset) || offset < 0 || offset >= totalSize) {
          return jsonError("Posisi potongan file tidak valid.", 400, { stage: "upload_chunk" });
        }
        if (!chunkBase64) {
          return jsonError("Isi potongan file kosong.", 400, { stage: "upload_chunk" });
        }

        let chunk: Buffer;
        try {
          chunk = Buffer.from(chunkBase64, "base64");
        } catch {
          return jsonError("Isi potongan file tidak valid.", 400, { stage: "upload_chunk" });
        }
        if (chunk.length <= 0) {
          return jsonError("Isi potongan file tidak valid.", 400, { stage: "upload_chunk" });
        }
        if (chunk.length > MAX_RELAY_CHUNK_BYTES) {
          return jsonError("Potongan file terlalu besar. Perkecil ukuran potongan.", 413, { stage: "upload_chunk" });
        }
        if (offset + chunk.length > totalSize) {
          return jsonError("Potongan file melebihi ukuran total file.", 400, { stage: "upload_chunk" });
        }

        const isFinal = offset + chunk.length >= totalSize;
        const bodyBytes = new Uint8Array(chunk.byteLength);
        bodyBytes.set(chunk);
        let geminiRes: Response;
        try {
          geminiRes = await fetch(uploadUrl, {
            method: "POST",
            headers: {
              "X-Goog-Upload-Offset": String(offset),
              "X-Goog-Upload-Command": isFinal ? "upload, finalize" : "upload",
            },
            body: bodyBytes,
          });
        } catch {
          return jsonError("Gagal menghubungi Gemini saat meneruskan potongan file. Coba lagi.", 502, {
            stage: "upload_chunk",
            offset,
          });
        }

        if (!geminiRes.ok) {
          const detail = await geminiRes.text().catch(() => "");
          const suffix = detail ? ` ${detail.slice(0, 200)}` : "";
          return jsonError(`Gemini menolak potongan upload (${geminiRes.status}).${suffix}`, 502, {
            stage: "upload_chunk",
            offset,
            isFinal,
          });
        }

        if (!isFinal) {
          const status = (geminiRes.headers.get("x-goog-upload-status") || "active").toLowerCase();
          if (status !== "active") {
            return jsonError(`Status upload Gemini tidak terduga (${status}). Mulai ulang unggahan.`, 502, {
              stage: "upload_chunk",
              offset,
            });
          }
          const receivedHeader = Number(geminiRes.headers.get("x-goog-upload-size-received"));
          const received =
            Number.isFinite(receivedHeader) && receivedHeader > 0 ? receivedHeader : offset + chunk.length;
          return Response.json({
            ok: true,
            mode: "resumable_chunk",
            offset,
            received,
            nextOffset: received,
            totalSize,
            isFinal: false,
          });
        }

        const payload = (await geminiRes.json().catch(() => null)) as Record<string, unknown> | null;
        const fileRaw = payload && typeof payload.file === "object" && payload.file !== null ? payload.file : null;
        const fileObj = (fileRaw || {}) as Record<string, unknown>;
        const fileUri = typeof fileObj.uri === "string" ? fileObj.uri : "";
        const fileName = typeof fileObj.name === "string" ? fileObj.name : "";
        const mimeType = typeof fileObj.mimeType === "string" ? fileObj.mimeType : "application/pdf";
        const state = typeof fileObj.state === "string" ? fileObj.state : "ACTIVE";
        if (!fileUri) {
          return jsonError("Upload selesai tetapi Gemini tidak mengembalikan URI file.", 502, {
            stage: "upload_chunk",
            isFinal: true,
          });
        }
        return Response.json({
          ok: true,
          mode: "file_api",
          fileUri,
          fileName,
          mimeType,
          state,
          size: totalSize,
        });
      }

      if (action === "status") {
        const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
        if (!fileName) return jsonError("fileName wajib diisi.", 400);
        const status = await getFileStatus(fileName);
        return Response.json({ ok: true, ...status });
      }

      // JSON inline upload (small file as base64)
      const filename = typeof body.filename === "string" && body.filename.trim() ? body.filename.trim() : "document.pdf";
      const fileBase64 = typeof body.fileBase64 === "string" ? body.fileBase64 : "";
      const mimeType = typeof body.mimeType === "string" && body.mimeType ? body.mimeType : "application/pdf";
      if (!fileBase64) return jsonError("Aksi tidak dikenal atau fileBase64 kosong.", 400);
      const approxBytes = Math.floor((fileBase64.length * 3) / 4);
      if (approxBytes > MAX_INLINE_BYTES) {
        return jsonError("File terlalu besar untuk inlineData (>3.5 MB). Gunakan alur resumable upload.", 413);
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
      const form = await req.formData().catch(() => null);
      if (!form) return jsonError("Request upload tidak valid. Gunakan multipart/form-data.", 400);

      const fileEntry = form.get("file");
      if (!(fileEntry instanceof File)) return jsonError("File PDF wajib dikirim pada field 'file'.", 400);
      if (!isPdfFile(fileEntry)) return jsonError("Hanya file PDF yang diizinkan.", 400);
      if (fileEntry.size <= 0) return jsonError("File PDF kosong atau rusak. Silakan pilih file lain.", 400);
      if (fileEntry.size > MAX_UPLOAD_BYTES) {
        return jsonError("Ukuran file melebihi batas 20 MB. Perkecil file lalu coba lagi.", 413);
      }

      const bytes = await fileEntry.arrayBuffer();
      const buffer = Buffer.from(bytes);
      const filename = fileEntry.name || "document.pdf";

      // <=3.5MB: return inline base64 (client sends as inlineData to analyze)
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

      // 3.5MB - 20MB: upload via Gemini File API server-side (works when not blocked by platform body limit)
      const ai = getGeminiClient();
      const blob = new Blob([buffer], { type: "application/pdf" });
      const uploaded = await ai.files.upload({
        file: blob,
        config: { mimeType: "application/pdf", displayName: filename },
      });

      const fileUri = uploaded.uri || "";
      const fileName = uploaded.name || "";
      const mimeType = uploaded.mimeType || "application/pdf";
      if (!fileUri) return jsonError("Gagal mengunggah file ke Gemini File API (URI kosong).", 502);

      let state = String((uploaded as { state?: unknown }).state || "ACTIVE");
      if (fileName && state && state !== "ACTIVE") {
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r, 1000));
          try {
            const info = await ai.files.get({ name: fileName });
            state = String((info as { state?: unknown }).state || state);
            if (state === "ACTIVE") break;
            if (state === "FAILED") return jsonError("Pemrosesan file di Gemini gagal. Coba unggah ulang PDF.", 502);
          } catch {
            /* ignore */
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

    return jsonError("Format request tidak didukung. Gunakan multipart/form-data atau JSON.", 415);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Gagal mengunggah dokumen.", 500);
  }
}

export async function GET() {
  return Response.json({
    ok: true,
    service: "upload",
    message: "Endpoint upload aktif. JSON action=start_resumable + upload_chunk untuk file >3 MB (<=20 MB), atau multipart/form-data.",
    limits: { inlineMaxBytes: MAX_INLINE_BYTES, uploadMaxBytes: MAX_UPLOAD_BYTES },
  });
}
