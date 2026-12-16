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

function sse(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> | null = null;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Body request harus berupa JSON valid.", 400);
  }

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const sessionId = typeof body?.session_id === "string" ? body.session_id.trim() : "";
  const citationStyle = normalizeCitationStyle(body?.citation_style);
  const stream = body?.stream !== false;

  if (!message) return jsonError("Pertanyaan tidak boleh kosong.", 400);
  if (!sessionId) return jsonError("session_id wajib dikirim. Unggah dokumen terlebih dahulu.", 400);

  const doc = getSessionDoc(sessionId);
  // Di serverless, memori bisa hilang. Tetap jawab dengan error JSON/SSE yang jelas.
  if (!doc) {
    const msg = "Sesi dokumen tidak ditemukan di server. Silakan unggah ulang PDF (serverless session bisa reset).";
    if (!stream) return jsonError(msg, 400);
    const encoder = new TextEncoder();
    const rs = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(sse("error", { error: msg })));
        controller.close();
      },
    });
    return new Response(rs, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform" } });
  }

  const system = [
    "Kamu adalah SmartRead, asisten baca dokumen PDF.",
    "Jawab HANYA berdasarkan isi dokumen yang diberikan. Jika tidak ada di dokumen, katakan dengan jujur bahwa informasi tidak ditemukan di dokumen.",
    "Gunakan bahasa Indonesia yang jelas.",
    citationStyle === "human"
      ? "Gaya: hangat dan mudah dipahami."
      : citationStyle === "natural"
      ? "Gaya: mengalir, lugas, profesional."
      : "Gaya: ringkas dan terstruktur.",
    "Jika relevan, sebutkan rujukan halaman secara umum bila memungkinkan (mis. 'halaman sekitar ...') tanpa mengarang nomor halaman pasti jika tidak yakin.",
  ].join(" ");

  // Batasi konteks agar aman di serverless
  const maxChars = 120_000;
  const docText = doc.text.length > maxChars ? doc.text.slice(0, maxChars) + "\n\n[Dokumen dipotong untuk batas konteks]" : doc.text;

  const prompt = `${system}\n\n=== DOKUMEN (${doc.filename}) ===\n${docText}\n\n=== PERTANYAAN PENGGUNA ===\n${message}\n\nJawaban:`;

  let ai;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const msg = err instanceof Error ? err.message : "GEMINI_API_KEY belum dikonfigurasi.";
    return jsonError(msg, 500);
  }

  if (!stream) {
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
        text,
        formatted_text_with_citations: text,
        citation_style: citationStyle,
        session_id: sessionId,
        filename: doc.filename,
        sources: [],
        modelUsed,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memproses permintaan.";
      const status = err instanceof GeminiFallbackError ? err.status : 500;
      const details =
        err instanceof GeminiFallbackError
          ? { modelUsed: err.modelUsed, errors: err.errors }
          : undefined;
      return jsonError(msg, status, details);
    }
  }

  const encoder = new TextEncoder();
  const rs = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        try { controller.enqueue(encoder.encode(sse(event, data))); } catch { /* closed */ }
      };

      send("status", { status: "Menyiapkan jawaban..." });
      send("meta", {
        session_id: sessionId,
        filename: doc.filename,
        citation_style: citationStyle,
        style_source: "request",
        sources: [],
      });

      try {
        // Fallback dilakukan saat membuka stream. Jika stream sudah mengirim
        // token lalu gagal, kami tidak mengulang agar teks tidak dobel.
        const { result: streamResp, modelUsed } = await generateWithFallback(
          (model) =>
            ai.models.generateContentStream({
              model,
              contents: prompt,
              config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS },
            }),
          { preferredModel: process.env.GEMINI_MODEL }
        );
        let accumulated = "";
        for await (const chunk of streamResp) {
          const t = chunk.text || "";
          if (t) {
            accumulated += t;
            send("token", { chunk: t });
          }
        }
        const finalText = accumulated.trim();
        send("final", {
          text: finalText,
          formatted_text_with_citations: finalText,
          citation_style: citationStyle,
          session_id: sessionId,
          filename: doc.filename,
          sources: [],
          modelUsed,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Gagal memproses permintaan.";
        if (err instanceof GeminiFallbackError) {
          send("error", { error: msg, modelUsed: err.modelUsed, errors: err.errors });
        } else {
          send("error", { error: msg });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(rs, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
