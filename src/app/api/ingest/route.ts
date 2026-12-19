import { NextRequest } from "next/server";
import {
  FAST_GEMINI_HTTP_OPTIONS,
  GeminiFallbackError,
  countPagesFromText,
  generateWithFallback,
  getGeminiClient,
  isPdfFile,
  jsonError,
  makeSessionId,
  redactSecrets,
  saveSessionDoc,
} from "@/lib/server-smartread";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const MAX_INLINE_BYTES = 3.5 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData().catch(() => null);
    if (!form) return jsonError("Request harus berupa multipart/form-data dengan field 'file'.", 400);

    const fileEntry = form.get("file");
    if (!(fileEntry instanceof File)) return jsonError("File PDF wajib dikirim pada field 'file'.", 400);
    if (!isPdfFile(fileEntry)) return jsonError("Hanya file PDF yang diizinkan.", 400);
    if (fileEntry.size <= 0) return jsonError("File PDF kosong atau rusak. Silakan pilih file lain.", 400);
    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      return jsonError("Ukuran PDF melebihi batas 20 MB. Perkecil file lalu coba lagi.", 413);
    }

    const sessionIdRaw = form.get("session_id");
    const session_id = typeof sessionIdRaw === "string" && sessionIdRaw.trim() ? sessionIdRaw.trim() : makeSessionId();

    const bytes = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const filename = fileEntry.name || "document.pdf";

    const ai = getGeminiClient();

    const extractPrompt = [
      "Ekstrak isi dokumen PDF ini menjadi teks polos yang rapi untuk keperluan tanya-jawab.",
      "Pertahankan struktur penting (judul/bab/poin/tabel seperlunya) dalam teks biasa.",
      "Jangan menambah komentar, jangan gunakan code fence.",
      "Jika dokumen hasil scan/gambar, baca teks yang terlihat semampunya.",
    ].join(" ");

    // Build file part: inlineData for <=3.5MB, else upload to File API and use fileData
    let filePart: unknown;
    let uploadMode: "inline" | "file_api" = "inline";
    if (fileEntry.size <= MAX_INLINE_BYTES) {
      filePart = { inlineData: { mimeType: "application/pdf", data: buffer.toString("base64") } };
    } else {
      uploadMode = "file_api";
      const blob = new Blob([buffer], { type: "application/pdf" });
      const uploaded = await ai.files.upload({
        file: blob,
        config: { mimeType: "application/pdf", displayName: filename },
      });
      const fileUri = uploaded.uri || "";
      const fileName = uploaded.name || "";
      if (!fileUri) return jsonError("Gagal mengunggah file ke Gemini File API (URI kosong).", 502);

      // Wait for ACTIVE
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
            // ignore
          }
        }
      }
      filePart = { fileData: { fileUri, mimeType: "application/pdf" } };
    }

    const { result, modelUsed, errors } = await generateWithFallback(
      (model) =>
        ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: extractPrompt }, filePart as never] }],
          config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS },
        }),
      { preferredModel: process.env.GEMINI_MODEL }
    );

    const text = (result.text || "").trim();
    if (!text) {
      return jsonError("Gagal mengekstrak teks dari PDF (hasil kosong). Coba file lain atau pastikan PDF tidak rusak.", 502, {
        modelUsed,
        errors,
      });
    }

    const page_count = countPagesFromText(text);
    saveSessionDoc({
      session_id,
      filename,
      page_count,
      text,
      created_at: Date.now(),
    });

    return Response.json({
      ok: true,
      session_id,
      filename,
      page_count,
      chunk_count: 1,
      message: "Dokumen berhasil diproses.",
      modelUsed,
      uploadMode,
    });
  } catch (err) {
    if (err instanceof GeminiFallbackError) {
      console.error("[api/ingest] Gemini fallback failed", {
        stage: "gemini_call",
        status: err.status,
        modelsTried: err.modelsTried,
      });
      return jsonError(err.message, err.status, { modelUsed: err.modelUsed, errors: err.errors });
    }
    const message = err instanceof Error ? err.message : "Terjadi kesalahan saat memproses dokumen.";
    console.error("[api/ingest] unhandled error", {
      stage: "unknown",
      message: redactSecrets(message).slice(0, 300),
    });
    return jsonError(message, 500);
  }
}

export async function GET() {
  return Response.json({ ok: true, service: "ingest", message: "Ingest endpoint aktif. Gunakan POST multipart/form-data." });
}
