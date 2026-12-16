export type HistoryItem = {
  id: string;
  filename: string;
  question: string;
  resultText: string;
  citationStyle: "default" | "human" | "natural";
  timestamp: number;
};

const KEY = "smartread_history_v1";
const MAX = 20;

export function loadHistory(): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x.id === "string")
      .map((x) => ({
        id: String(x.id),
        filename: String(x.filename || "Dokumen"),
        question: String(x.question || ""),
        resultText: String(x.resultText || x.text || ""),
        citationStyle: (x.citationStyle === "human" || x.citationStyle === "natural" ? x.citationStyle : "default"),
        timestamp: Number(x.timestamp || Date.now()),
      }))
      .slice(0, MAX);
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
    filename: item.filename,
    question: item.question,
    resultText: item.resultText,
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
