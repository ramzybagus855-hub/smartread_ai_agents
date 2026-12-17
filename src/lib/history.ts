export type HistoryItem = {
  id: string;
  fileName: string;
  filename?: string; // compat
  prompt: string;
  question?: string; // compat
  result: string;
  resultText?: string; // compat
  modelUsed?: string;
  citationStyle: "default" | "human" | "natural";
  timestamp: number;
};

const KEY = "smartread_history";
const LEGACY_KEY = "smartread_history_v1";
const MAX = 25;

function normalize(item: unknown): HistoryItem | null {
  if (!item || typeof item !== "object") return null;
  const x = item as Record<string, unknown>;
  const id = typeof x.id === "string" ? x.id : "";
  if (!id) return null;
  const fileName = String(x.fileName || x.filename || "Dokumen");
  const prompt = String(x.prompt || x.question || "");
  const result = String(x.result || x.resultText || x.text || "");
  const modelUsed = typeof x.modelUsed === "string" ? x.modelUsed : undefined;
  const cs = x.citationStyle;
  const citationStyle = cs === "human" || cs === "natural" ? cs : "default";
  const timestamp = Number(x.timestamp || Date.now());
  return { id, fileName, filename: fileName, prompt, question: prompt, result, resultText: result, modelUsed, citationStyle, timestamp };
}

export function loadHistory(): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map(normalize).filter((x): x is HistoryItem => Boolean(x)).slice(0, MAX);
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX)));
  } catch {
    // ignore
  }
}

export function addHistoryItem(item: Omit<HistoryItem, "id" | "timestamp"> & { id?: string; timestamp?: number }): HistoryItem[] {
  const current = loadHistory();
  const next: HistoryItem = {
    id: item.id || `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    fileName: item.fileName || item.filename || "Dokumen",
    filename: item.fileName || item.filename || "Dokumen",
    prompt: item.prompt || item.question || "",
    question: item.prompt || item.question || "",
    result: item.result || item.resultText || "",
    resultText: item.result || item.resultText || "",
    modelUsed: item.modelUsed,
    citationStyle: item.citationStyle,
    timestamp: item.timestamp || Date.now(),
  };
  const merged = [next, ...current].slice(0, MAX);
  saveHistory(merged);
  return merged;
}

export function removeHistoryItem(id: string): HistoryItem[] {
  const current = loadHistory().filter((x) => x.id !== id);
  saveHistory(current);
  return current;
}

export function clearHistory(): HistoryItem[] {
  saveHistory([]);
  return [];
}
