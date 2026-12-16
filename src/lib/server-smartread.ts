import { GoogleGenAI } from "@google/genai";

export type CitationStyle = "default" | "human" | "natural";

export type SessionDoc = {
  session_id: string;
  filename: string;
  page_count: number;
  text: string;
  created_at: number;
};

type Store = Map<string, SessionDoc>;

function getStore(): Store {
  const g = globalThis as unknown as { __SMARTREAD_STORE__?: Store };
  if (!g.__SMARTREAD_STORE__) g.__SMARTREAD_STORE__ = new Map();
  return g.__SMARTREAD_STORE__;
}

export function saveSessionDoc(doc: SessionDoc) {
  getStore().set(doc.session_id, doc);
}

export function getSessionDoc(sessionId: string): SessionDoc | undefined {
  return getStore().get(sessionId);
}

export function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum dikonfigurasi di environment server.");
  }
  return new GoogleGenAI({ apiKey });
}

export function jsonError(message: string, status = 500, extra?: Record<string, unknown>) {
  return Response.json({ error: message, ...extra }, { status });
}

export function safeJsonParse(text: string): unknown {
  try { return JSON.parse(text); } catch { return null; }
}

export function normalizeCitationStyle(value: unknown): CitationStyle {
  return value === "human" || value === "natural" || value === "default" ? value : "default";
}
