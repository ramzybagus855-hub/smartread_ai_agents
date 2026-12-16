import { NextRequest } from "next/server";
import {
  FAST_GEMINI_HTTP_OPTIONS,
  GeminiFallbackError,
  generateWithFallback,
  getGeminiClient,
  getSessionDoc,
  jsonError,
  normalizeCitationStyle,
} from "@/lib/server-smartread";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Alias endpoint untuk /api/analyze (serverless). Menerima JSON yang sama seperti /api/chat.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> | null = null;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Body request harus berupa JSON valid.", 400);
  }

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const sessionId = typeof body?.session_id === "string" ? body.session_id.trim() : (typeof body?.sessionId === "string" ? body.sessionId.trim() : "");
  const citationStyle = normalizeCitationStyle(body?.citation_style);

  if (!message) return jsonError("Pertanyaan tidak boleh kosong.", 400);
  if (!sessionId) return jsonError("session_id wajib dikirim. Unggah dokumen terlebih dahulu.", 400);

  const doc = getSessionDoc(sessionId);
  if (!doc) return jsonError("Sesi dokumen tidak ditemukan di server. Silakan unggah ulang PDF.", 400);

  let ai;
  try {
    ai = getGeminiClient();
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "GEMINI_API_KEY belum dikonfigurasi.", 500);
  }

  const docText = doc.text.length > 120_000 ? doc.text.slice(0, 120_000) + "\n\n[Dokumen dipotong]" : doc.text;
  const prompt = [
    "Kamu adalah SmartRead. Jawab hanya berdasarkan dokumen.",
    citationStyle === "human" ? "Gaya: hangat dan mudah dipahami." : citationStyle === "natural" ? "Gaya: mengalir, lugas, profesional." : "Gaya: ringkas dan terstruktur.",
    `\n=== DOKUMEN (${doc.filename}) ===\n${docText}`,
    `\n=== PERTANYAAN ===\n${message}`,
  ].join("\n");

  try {
    const { result, modelUsed } = await generateWithFallback(
      (model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS },
        }),
      { preferredModel: process.env.GEMINI_MODEL }
    );
    const text = (result.text || "").trim();
    return Response.json({
      ok: true,
      text,
      formatted_text_with_citations: text,
      citation_style: citationStyle,
      session_id: sessionId,
      filename: doc.filename,
      sources: [],
      modelUsed,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses analisis.";
    const status = err instanceof GeminiFallbackError ? err.status : 500;
    const details =
      err instanceof GeminiFallbackError
        ? { modelUsed: err.modelUsed, errors: err.errors }
        : undefined;
    return jsonError(message, status, details);
  }
}

export async function GET() {
  return Response.json({ ok: true, service: "analyze", message: "Analyze endpoint aktif. Gunakan POST." });
}
