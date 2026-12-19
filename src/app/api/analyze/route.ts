export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
  redactSecrets,
} from "@/lib/server-smartread";

const MAX_INLINE_BYTES = 3 * 1024 * 1024;
const MAX_MESSAGE_CHARS = 8000;
const SAFE_GEMINI_FILE_PATH = /^\/(?:v1beta|v1)\/files\/[A-Za-z0-9._-]+$/;

function normalizePdfMime(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === "") return "application/pdf";
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (!value || value === "application/pdf" || value === "application/x-pdf") {
    return "application/pdf";
  }
  return null;
}

function isSafeGeminiFileUri(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === "https:" &&
      url.hostname === "generativelanguage.googleapis.com" &&
      !url.port &&
      !url.username &&
      !url.password &&
      SAFE_GEMINI_FILE_PATH.test(url.pathname) &&
      !url.searchParams.has("key") &&
      !url.searchParams.has("api_key")
    );
  } catch {
    return false;
  }
}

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

  try {
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
      return jsonError("GEMINI_API_KEY belum dikonfigurasi di Environment Variables Vercel.", 500, {
        stage: "validate_env",
        details: ["GEMINI_API_KEY kosong/tidak ada di environment runtime."],
      });
    }

    let message = "";
    let sessionId = "";
    let citationStyle: ReturnType<typeof normalizeCitationStyle> = "default";
    let fileUri = "";
    let fileBase64 = "";
    let mimeType = "application/pdf";
    let filename = "document.pdf";

    try {
      if (contentType.includes("multipart/form-data")) {
        const form = await req.formData().catch(() => null);
        if (!form) {
          return jsonError("Request multipart tidak valid.", 400, { stage: "parse_input" });
        }
        const msgRaw = form.get("message");
        const promptRaw = form.get("prompt");
        message = (typeof msgRaw === "string" && msgRaw.trim()) ? msgRaw.trim() : (typeof promptRaw === "string" ? promptRaw.trim() : "");
        const sidRaw = form.get("session_id") || form.get("sessionId");
        sessionId = typeof sidRaw === "string" && sidRaw.trim() ? sidRaw.trim() : "";
        citationStyle = normalizeCitationStyle(form.get("citation_style"));
        const fu = form.get("fileUri");
        fileUri = typeof fu === "string" ? fu.trim() : "";
        const fileEntry = form.get("file");
        if (fileEntry instanceof File) {
          if (!isPdfFile(fileEntry)) return jsonError("Hanya file PDF yang diizinkan.", 400, { stage: "parse_input" });
          if (fileEntry.size <= 0) return jsonError("File PDF kosong atau rusak.", 400, { stage: "parse_input" });
          if (fileEntry.size > 3 * 1024 * 1024) {
            return jsonError("File terlalu besar untuk alur ini. Gunakan upload resumable.", 413, { stage: "parse_input" });
          }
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
          return jsonError("Body request harus berupa JSON valid.", 400, { stage: "parse_input" });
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
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal membaca input request.";
      return jsonError(msg, 400, { stage: "parse_input", details: [msg] });
    }

    if (fileBase64.startsWith("data:")) {
      const idx = fileBase64.indexOf("base64,");
      if (idx >= 0) fileBase64 = fileBase64.slice(idx + "base64,".length).trim();
    }

    if (!message) return jsonError("Pertanyaan/instruksi analisis tidak boleh kosong.", 400, { stage: "parse_input" });
    if (message.length > MAX_MESSAGE_CHARS) {
      return jsonError(`Instruksi analisis terlalu panjang (maks ${MAX_MESSAGE_CHARS} karakter).`, 400, {
        stage: "validate_input",
      });
    }

    const pdfMime = normalizePdfMime(mimeType);
    if (!pdfMime) {
      return jsonError("Hanya dokumen PDF yang didukung.", 400, { stage: "validate_input" });
    }
    mimeType = pdfMime;

    if (fileUri) {
      if (!isSafeGeminiFileUri(fileUri)) {
        return jsonError("fileUri Gemini tidak valid atau tidak diizinkan.", 400, { stage: "validate_input" });
      }
    } else if (fileBase64) {
      if (!/^[A-Za-z0-9+/=\r\n]+$/.test(fileBase64)) {
        return jsonError("Data fileBase64 tidak valid.", 400, { stage: "validate_input" });
      }
      const approxBytes = Math.floor((fileBase64.length * 3) / 4);
      if (approxBytes <= 0) {
        return jsonError("File PDF kosong atau rusak.", 400, { stage: "validate_input" });
      }
      if (approxBytes > MAX_INLINE_BYTES) {
        return jsonError("File terlalu besar untuk inlineData (>3 MB). Gunakan alur upload resumable.", 413, {
          stage: "validate_input",
        });
      }
    }

    let ai;
    try {
      ai = getGeminiClient();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal inisialisasi Gemini client.";
      return jsonError(msg, 500, { stage: "validate_env", details: [msg] });
    }

    let contents: unknown;
    let sourceName = filename;
    let usedSessionId = sessionId || undefined;

    try {
      if (fileUri) {
        const prompt = buildAnalysisPrompt({ filename, userInstruction: message, citationStyle });
        contents = [{ role: "user", parts: [{ text: prompt }, { fileData: { fileUri, mimeType } }] }];
      } else if (fileBase64) {
        const prompt = buildAnalysisPrompt({ filename, userInstruction: message, citationStyle });
        contents = [{ role: "user", parts: [{ text: prompt }, { inlineData: { mimeType, data: fileBase64 } }] }];
      } else {
        if (!sessionId) {
          return jsonError("session_id wajib dikirim, atau kirim fileUri/fileBase64/file (multipart) untuk analisis langsung.", 400, { stage: "parse_input" });
        }
        const doc = getSessionDoc(sessionId);
        if (!doc) {
          return jsonError("Sesi dokumen tidak ditemukan di server. Silakan unggah ulang PDF (sesi serverless bisa reset).", 400, { stage: "parse_input" });
        }
        sourceName = doc.filename;
        usedSessionId = doc.session_id;
        const prompt = buildAnalysisPrompt({ filename: doc.filename, docText: doc.text, userInstruction: message, citationStyle });
        contents = prompt;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Gagal membangun payload analisis.";
      return jsonError(msg, 400, { stage: "parse_input", details: [msg] });
    }

    try {
      const { result, modelUsed, errors } = await generateWithFallback(
        (model) =>
          ai.models.generateContent({
            model,
            contents: contents as never,
            config: { httpOptions: FAST_GEMINI_HTTP_OPTIONS, temperature: 0.2 },
          }),
        { preferredModel: process.env.GEMINI_MODEL }
      );

      const resultText = result && typeof (result as { text?: unknown }).text === "string"
        ? (result as { text: string }).text.trim()
        : "";
      if (!resultText) {
        return jsonError("AI tidak menghasilkan jawaban. Coba ulangi analisis.", 502, {
          stage: "format_output",
          modelUsed,
          details: errors.map((e) => `${e.model}: [${e.status ?? "ERR"}] ${e.message}`),
        });
      }

      return Response.json({
        ok: true,
        text: resultText,
        result: resultText,
        formatted_text_with_citations: resultText,
        citation_style: citationStyle,
        session_id: usedSessionId || null,
        filename: sourceName,
        sources: [],
        modelUsed,
      });
    } catch (err) {
      if (err instanceof GeminiFallbackError) {
        const details = (err.errors || []).map((e) => `${e.model}: [${e.status ?? "ERR"}] ${e.message ?? ""}`);
        console.error("[api/analyze] Gemini fallback failed", {
          stage: "gemini_call",
          status: err.status,
          modelsTried: err.modelsTried,
        });
        return jsonError(err.message, err.status || 502, { stage: "gemini_call", modelUsed: err.modelUsed, details });
      }
      const messageErr = err instanceof Error ? err.message : "Gagal memproses analisis.";
      console.error("[api/analyze] unexpected Gemini error", {
        stage: "gemini_call",
        message: redactSecrets(messageErr).slice(0, 300),
      });
      return jsonError(messageErr, 502, { stage: "gemini_call", details: [messageErr] });
    }
  } catch (err) {
    const messageErr = err instanceof Error ? err.message : "Terjadi kesalahan server saat /api/analyze.";
    console.error("[api/analyze] unhandled error", {
      stage: "unknown",
      message: redactSecrets(messageErr).slice(0, 300),
    });
    return jsonError(messageErr, 500, { stage: "unknown", details: [messageErr] });
  }
}

export async function GET() {
  return Response.json({ ok: true, service: "analyze", message: "Analyze endpoint aktif. Gunakan POST." });
}
