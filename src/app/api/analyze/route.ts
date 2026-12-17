export const dynamic = "force-dynamic";
export const maxDuration = 10;

import { NextRequest } from "next/server";
import {
  FAST_GEMINI_HTTP_OPTIONS,
  GeminiFallbackError,
  buildAnalysisPrompt,
  generateWithFallback,
  getGeminiClient,
  getSessionDoc,
  isPdfFile,
  jsonError,
  normalizeCitationStyle,
} from "@/lib/server-smartread";

type AnalyzeBody = {
  message?: string;
  prompt?: string;
  session_id?: string;
  sessionId?: string;
  citation_style?: unknown;
  fileUri?: string;
  fileBase64?: string;
  mimeType?: string;
  filename?: string;
  fileName?: string;
};

export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";

  let message = "";
  let sessionId = "";
  let citationStyle: ReturnType<typeof normalizeCitationStyle> = "default";
  let fileUri = "";
  let fileBase64 = "";
  let mimeType = "application/pdf";
  let filename = "document.pdf";

  // Support multipart/form-data for small files (<=3MB) sent directly from client
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (!form) return jsonError("Request multipart tidak valid.", 400);
    const msgRaw = form.get("message");
    const promptRaw = form.get("prompt");
    message = (typeof msgRaw === "string" && msgRaw.trim()) ? msgRaw.trim() : (typeof promptRaw === "string" ? promptRaw.trim() : "");
    const sidRaw = form.get("session_id") || form.get("sessionId");
    sessionId = typeof sidRaw === "string" && sidRaw.trim() ? sidRaw.trim() : "";
    citationStyle = normalizeCitationStyle(form.get("citation_style"));
    fileUri = typeof form.get("fileUri") === "string" ? String(form.get("fileUri")).trim() : "";
    const fileEntry = form.get("file");
    if (fileEntry instanceof File) {
      if (!isPdfFile(fileEntry)) return jsonError("Hanya file PDF yang diizinkan.", 400);
      if (fileEntry.size <= 0) return jsonError("File PDF kosong atau rusak.", 400);
      if (fileEntry.size > 3 * 1024 * 1024) return jsonError("File terlalu besar untuk alur ini. Gunakan upload resumable.", 413);
      const buf = Buffer.from(await fileEntry.arrayBuffer());
      fileBase64 = buf.toString("base64");
      mimeType = fileEntry.type || "application/pdf";
      filename = fileEntry.name || "document.pdf";
    } else {
      const fb = form.get("fileBase64");
      if (typeof fb === "string" && fb.trim()) fileBase64 = fb.trim();
      const mt = form.get("mimeType");
      if (typeof mt === "string" && mt.trim()) mimeType = mt.trim();
      const fn = form.get("filename") || form.get("fileName");
      if (typeof fn === "string" && fn.trim()) filename = fn.trim();
    }
  } else {
    let body: AnalyzeBody | null = null;
    try {
      body = (await req.json()) as AnalyzeBody;
    } catch {
      return jsonError("Body request harus berupa JSON valid.", 400);
    }
    message = (typeof body?.message === "string" && body.message.trim())
      ? body.message.trim()
      : (typeof body?.prompt === "string" ? body.prompt.trim() : "");
    sessionId = (typeof body?.session_id === "string" && body.session_id.trim())
      ? body.session_id.trim()
      : (typeof body?.sessionId === "string" ? body.sessionId.trim() : "");
    citationStyle = normalizeCitationStyle(body?.citation_style);
    fileUri = typeof body?.fileUri === "string" ? body.fileUri.trim() : "";
    fileBase64 = typeof body?.fileBase64 === "string" ? body.fileBase64.trim() : "";
    mimeType = typeof body?.mimeType === "string" && body.mimeType.trim() ? body.mimeType.trim() : "application/pdf";
    filename = (typeof body?.filename === "string" && body.filename.trim())
      ? body.filename.trim()
      : (typeof body?.fileName === "string" && body.fileName.trim() ? body.fileName.trim() : "document.pdf");
  }

  if (fileBase64.startsWith("data:")) {
    const idx = fileBase64.indexOf("base64,");
    if (idx >= 0) fileBase64 = fileBase64.slice(idx + "base64,".length).trim();
  }

  if (!message) return jsonError("Pertanyaan/instruksi analisis tidak boleh kosong.", 400);

  let ai;
  try {
    ai = getGeminiClient();
  } catch {
    return jsonError("GEMINI_API_KEY belum dikonfigurasi di Environment Variables Vercel.", 500);
  }

  // Build contents: either from uploaded file (fileUri/inlineData) or from stored session text
  let contents: unknown;
  let sourceName = filename;
  let usedSessionId = sessionId || undefined;

  if (fileUri) {
    const prompt = buildAnalysisPrompt({ filename, userInstruction: message, citationStyle });
    contents = [{ role: "user", parts: [{ text: prompt }, { fileData: { fileUri, mimeType } }] }];
  } else if (fileBase64) {
    const prompt = buildAnalysisPrompt({ filename, userInstruction: message, citationStyle });
    contents = [{ role: "user", parts: [{ text: prompt }, { inlineData: { mimeType, data: fileBase64 } }] }];
  } else {
    if (!sessionId) {
      return jsonError("session_id wajib dikirim, atau kirim fileUri/fileBase64/file (multipart) untuk analisis langsung.", 400);
    }
    const doc = getSessionDoc(sessionId);
    if (!doc) {
      return jsonError("Sesi dokumen tidak ditemukan di server. Silakan unggah ulang PDF (sesi serverless bisa reset).", 400);
    }
    sourceName = doc.filename;
    usedSessionId = doc.session_id;
    const prompt = buildAnalysisPrompt({ filename: doc.filename, docText: doc.text, userInstruction: message, citationStyle });
    contents = prompt;
  }

  try {
    const { result, modelUsed, errors, details } = await generateWithFallback(
      (model) =>
        ai.models.generateContent({
          model,
          contents: contents as never,
          config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS, temperature: 0.2 },
        }),
      { preferredModel: process.env.GEMINI_MODEL }
    );

    const text = (result.text || "").trim();
    if (!text) {
      return jsonError("AI tidak menghasilkan jawaban. Coba ulangi analisis.", 502, { modelUsed, errors, details });
    }

    return Response.json({
      ok: true,
      text,
      result: text,
      formatted_text_with_citations: text,
      citation_style: citationStyle,
      session_id: usedSessionId || null,
      filename: sourceName,
      sources: [],
      modelUsed,
    });
  } catch (err) {
    if (err instanceof GeminiFallbackError) {
      const details = (err.errors || []).map((e: { model?: string; status?: number | null; message?: string }) => `${e.model}: [${e.status ?? "ERR"}] ${e.message ?? ""}`);
      return jsonError(err.message, err.status, { modelUsed: err.modelUsed, errors: err.errors, details });
    }
    const messageErr = err instanceof Error ? err.message : "Gagal memproses analisis.";
    return jsonError(messageErr, 500, { details: [messageErr] });
  }
}

export async function GET() {
  return Response.json({ ok: true, service: "analyze", message: "Analyze endpoint aktif. Gunakan POST." });
}
