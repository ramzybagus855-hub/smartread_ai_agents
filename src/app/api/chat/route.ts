import { NextRequest } from "next/server";
import {
  FAST_GEMINI_HTTP_OPTIONS,
  GeminiFallbackError,
  buildAnalysisPrompt,
  generateWithFallback,
  getGeminiClient,
  getSessionDoc,
  jsonError,
  normalizeCitationStyle,
  redactSecrets,
} from "@/lib/server-smartread";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_MESSAGE_CHARS = 8000;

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
  if (message.length > MAX_MESSAGE_CHARS) {
    return jsonError(`Pertanyaan terlalu panjang (maks ${MAX_MESSAGE_CHARS} karakter).`, 400);
  }
  if (!sessionId) return jsonError("session_id wajib dikirim. Unggah dokumen terlebih dahulu.", 400);

  const doc = getSessionDoc(sessionId);
  if (!doc) {
    const msg = "Sesi dokumen tidak ditemukan di server. Silakan unggah ulang PDF (sesi serverless bisa reset).";
    return jsonError(msg, 400);
  }

  const prompt = buildAnalysisPrompt({
    filename: doc.filename,
    docText: doc.text,
    userInstruction: message,
    citationStyle,
  });

  let ai;
  try {
    ai = getGeminiClient();
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "GEMINI_API_KEY belum dikonfigurasi.", 500);
  }

  if (!stream) {
    try {
      const { result, modelUsed } = await generateWithFallback(
        (model) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS, temperature: 0.2 },
          }),
        { preferredModel: process.env.GEMINI_MODEL }
      );
      const text = (result?.text || "").trim();
      if (!text) {
        return jsonError("AI tidak menghasilkan jawaban. Coba ulangi pertanyaan.", 502, { modelUsed });
      }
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
      if (err instanceof GeminiFallbackError) {
        console.error("[api/chat] Gemini fallback failed", {
          stage: "gemini_call",
          status: err.status,
          modelsTried: err.modelsTried,
        });
        return jsonError(err.message, err.status, { modelUsed: err.modelUsed, errors: err.errors });
      }
      const messageErr = err instanceof Error ? err.message : "Gagal memproses permintaan.";
      console.error("[api/chat] unexpected error", {
        stage: "gemini_call",
        message: redactSecrets(messageErr).slice(0, 300),
      });
      return jsonError(messageErr, 500);
    }
  }

  // Non-streaming generation wrapped as SSE for compatibility with existing client
  const encoder = new TextEncoder();
  const rs = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          /* closed */
        }
      };

      send("status", { status: "Menganalisis dokumen..." });
      send("meta", {
        session_id: sessionId,
        filename: doc.filename,
        citation_style: citationStyle,
        style_source: "request",
        sources: [],
      });

      try {
        const { result, modelUsed } = await generateWithFallback(
          (model) =>
            ai.models.generateContent({
              model,
              contents: prompt,
              config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS, temperature: 0.2 },
            }),
          { preferredModel: process.env.GEMINI_MODEL }
        );
        const finalText = (result?.text || "").trim();
        if (!finalText) {
          send("error", { error: "AI tidak menghasilkan jawaban. Coba ulangi pertanyaan." });
          return;
        }
        send("final", {
          ok: true,
          text: finalText,
          formatted_text_with_citations: finalText,
          citation_style: citationStyle,
          session_id: sessionId,
          filename: doc.filename,
          sources: [],
          modelUsed,
        });
      } catch (err) {
        if (err instanceof GeminiFallbackError) {
          console.error("[api/chat] stream Gemini fallback failed", {
            stage: "gemini_call",
            status: err.status,
            modelsTried: err.modelsTried,
          });
          send("error", { error: err.message, modelUsed: err.modelUsed, errors: err.errors });
        } else {
          const messageErr = err instanceof Error ? err.message : "Gagal memproses permintaan.";
          console.error("[api/chat] stream unexpected error", {
            stage: "gemini_call",
            message: redactSecrets(messageErr).slice(0, 300),
          });
          send("error", { error: messageErr });
        }
      } finally {
        try {
          controller.close();
        } catch {
          /* already closed */
        }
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

export async function GET() {
  return Response.json({ ok: true, service: "chat", message: "Chat endpoint aktif. Gunakan POST." });
}
