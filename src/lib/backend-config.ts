export interface BackendHealthStatus {
  connected: boolean;
  baseUrl: string;
  model?: string;
  service?: string;
  error?: string;
  citationStyles?: string[];
}

export interface CitationSource {
  id: string;
  page: number;
  excerpt: string;
  source_name?: string;
}

export type CitationStyle = "default" | "human" | "natural";

export const SMARTREAD_NOT_FOUND_MARKER =
  "Maaf, informasi mengenai hal tersebut tidak tersedia di dalam dokumen yang diunggah";

export const SMARTREAD_DEFAULTS = {
  appName: "SmartRead",
  personaName: "Asisten Baca Pintar",
  tagline: "Citation & Synthesis, jadi lebih manusiawi.",
  defaultCitationStyle: "default" as CitationStyle,
};

export function getApiBaseUrl(): string {
  const raw =
    (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) ||
    "http://localhost:8000";
  return raw.replace(/\/+$/, "");
}

export function getApiBaseUrlClient(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  return raw.replace(/\/+$/, "");
}
