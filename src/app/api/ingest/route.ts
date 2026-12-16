import { NextRequest } from "next/server";
import {
  FAST_GEMINI_HTTP_OPTIONS,
  GeminiFallbackError,
  generateWithFallback,
  getGeminiClient,
  jsonError,
  saveSessionDoc,
} from "@/lib/server-smartread";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function makeSessionId() {
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function countPagesFromText(text: string): number {
  // Heuristic: PDF page breaks often appear as form feed; fallback to 1.
  const ff = (text.match(/\f/g) || []).length;
  return Math.max(1, ff ? ff + 1 : 1);
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData().catch(() => null);
    if (!form) return jsonError("Request harus berupa multipart/form-data.", 400);

    const fileEntry = form.get("file");
    if (!(fileEntry instanceof File)) {
      return jsonError("File PDF wajib dikirim pada field 'file'.", 400);
    }

    const name = fileEntry.name || "document.pdf";
    const lower = name.toLowerCase();
    const isPdf = fileEntry.type === "application/pdf" || lower.endsWith(".pdf");
    if (!isPdf) return jsonError("Hanya file PDF yang diizinkan.", 400);

    const maxBytes = 10 * 1024 * 1024;
    if (fileEntry.size > maxBytes) return jsonError("Ukuran PDF melebihi batas 10 MB.", 400);

    const sessionIdRaw = form.get("session_id");
    const session_id =
      typeof sessionIdRaw === "string" && sessionIdRaw.trim() ? sessionIdRaw.trim() : makeSessionId();

    const bytes = await fileEntry.arrayBuffer();
    const base64 = Buffer.from(bytes).toString("base64");

    const ai = getGeminiClient();

    const prompt = [
      "Ekstrak isi dokumen PDF ini menjadi teks polos yang rapi untuk keperluan tanya-jawab.",
      "Kembalikan hanya teks hasil ekstraksi (tanpa markdown/code fence).",
      "Jika ada halaman, pertahankan pemisah alami; jangan menambah komentar.",
    ].join(" ");

    const { result, modelUsed } = await generateWithFallback(
      (model) =>
        ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: "application/pdf",
                    data: base64,
                  },
                },
              ],
            },
          ],
          config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS },
        }),
      { preferredModel: process.env.GEMINI_MODEL }
    );

    const text = (result.text || "").trim();
    if (!text) {
      return jsonError("Gagal mengekstrak teks dari PDF (hasil kosong).", 500);
    }

    // Simpan di memori serverless instance (best-effort). Cukup untuk demo/alur UI.
    const page_count = countPagesFromText(text);
    saveSessionDoc({
      session_id,
      filename: name,
      page_count,
      text,
      created_at: Date.now(),
    });

    return Response.json({
      session_id,
      filename: name,
      page_count,
      chunk_count: 1,
      message: "Dokumen berhasil diproses.",
      modelUsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan saat ingest dokumen.";
    const status = err instanceof GeminiFallbackError ? err.status : 500;
    const details =
      err instanceof GeminiFallbackError
        ? { modelUsed: err.modelUsed, errors: err.errors }
        : undefined;
    return jsonError(message, status, details);
  }
}
