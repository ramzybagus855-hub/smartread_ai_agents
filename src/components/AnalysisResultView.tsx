"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Download, Maximize2, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { CitationStyle } from "@/lib/backend-client";

export type AnalysisResultMode = "modal" | "inline";

export interface AnalysisResultViewProps {
  mode: AnalysisResultMode;
  fileName?: string;
  timestamp?: number | null;
  text: string;
  modelUsed?: string;
  citationStyle?: CitationStyle;
  prompt?: string;
  fileSize?: number;
  onClose?: () => void;
  onExpand?: () => void;
  /** When this value changes, accordion state resets to default (first panel open). */
  resultKey?: string | number;
  /** When false (inline mode), allow content to grow naturally without internal scroll cap. */
  maxBodyHeight?: boolean;
}

type Section = { id: string; title: string; content: string };

function formatDateTime(ts?: number | null) {
  if (!ts) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString("id-ID");
  }
}

function formatFileSize(bytes?: number) {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "section";
}

function splitMarkdownSections(markdown: string): Section[] {
  const src = (markdown || "").replace(/\r\n/g, "\n").trim();
  if (!src) return [];

  const lines = src.split("\n");
  const headingRegex = /^(#{2,3})\s+(.+?)\s*#*\s*$/;
  const matches: Array<{ index: number; level: number; title: string }> = [];

  lines.forEach((line, idx) => {
    const m = line.match(headingRegex);
    if (m) {
      matches.push({ index: idx, level: m[1].length, title: m[2].trim() });
    }
  });

  if (matches.length === 0) {
    return [{ id: "hasil-analisis", title: "Hasil Analisis", content: src }];
  }

  const sections: Section[] = [];

  const first = matches[0];
  const preamble = lines.slice(0, first.index).join("\n").trim();
  if (preamble) {
    sections.push({ id: "ringkasan-awal", title: "Ringkasan Awal", content: preamble });
  }

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const next = matches[i + 1];
    const content = lines.slice(cur.index + 1, next ? next.index : lines.length).join("\n").trim();
    sections.push({
      id: `${slugify(cur.title)}-${i}`,
      title: cur.title || `Bagian ${i + 1}`,
      content: content || "_(Tidak ada isi pada bagian ini.)_",
    });
  }

  return sections.length > 0 ? sections : [{ id: "hasil-analisis", title: "Hasil Analisis", content: src }];
}

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function defaultOpenIds(sections: Section[]): Record<string, boolean> {
  const initial: Record<string, boolean> = {};
  sections.forEach((s, idx) => {
    initial[s.id] = idx === 0;
  });
  return initial;
}

function countCitationMentions(text: string): number {
  const matches = text.match(/\[(?:Hal(?:aman)?\.?\s*[^\]\n]+|Sumber\s*[^\]\n]+)\]/gi);
  return matches ? matches.length : 0;
}

export function AnalysisResultView({
  mode,
  fileName,
  timestamp,
  text,
  modelUsed,
  citationStyle,
  prompt,
  fileSize,
  onClose,
  onExpand,
  resultKey,
}: AnalysisResultViewProps) {
  void modelUsed;
  const [copied, setCopied] = useState(false);
  const sections = useMemo(() => splitMarkdownSections(text), [text]);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() => defaultOpenIds(sections));

  useEffect(() => {
    setOpenIds(defaultOpenIds(sections));
  }, [resultKey, text, sections]);

  const canCopy = Boolean(text && text.trim());
  const allOpen = sections.length > 0 && sections.every((s) => openIds[s.id]);
  const noneOpen = sections.length > 0 && sections.every((s) => !openIds[s.id]);

  const toggle = (id: string) => setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const openAll = () => {
    const next: Record<string, boolean> = {};
    sections.forEach((s) => {
      next[s.id] = true;
    });
    setOpenIds(next);
  };
  const closeAll = () => {
    const next: Record<string, boolean> = {};
    sections.forEach((s) => {
      next[s.id] = false;
    });
    setOpenIds(next);
  };

  const handleCopy = async () => {
    if (!canCopy) return;
    try {
      await navigator.clipboard.writeText(text || "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const baseName = (fileName || "smartread-hasil").replace(/\.pdf$/i, "").trim() || "smartread-hasil";
  const isModal = mode === "modal";
  const citationCount = countCitationMentions(text);

  return (
    <div
      className={
        isModal
          ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#f8faf3]"
          : "min-w-0 overflow-hidden rounded-xl border border-[#d8ddd2] bg-[#ffffff]"
      }
    >
      <div className="flex shrink-0 flex-col gap-3 border-b border-[#dbe1d5] p-3 sm:p-4 lg:p-5">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1 space-y-2 sm:space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-[#d8ebd6] px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#1f4a25] sm:px-3 sm:text-xs">
                Hasil siap ditinjau
              </span>
              <span className="text-[11px] text-[#5f665a] tabular-meta sm:text-xs">{formatDateTime(timestamp)}</span>
            </div>

            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-wide text-[#6a7463] uppercase sm:text-xs">Hasil Analisis</p>
              <h2
                id={`result-doc-title-${mode}`}
                title={fileName || "Dokumen PDF"}
                className="mt-1 min-w-0 break-words font-display text-lg leading-snug font-semibold tracking-[-0.01em] text-[#42503d] sm:text-xl lg:text-2xl"
              >
                {fileName || "Dokumen PDF"}
              </h2>
              {prompt ? (
                <p
                  title={isModal ? prompt : undefined}
                  className={`mt-1.5 max-w-prose text-[12px] leading-[1.55] break-words text-[#5f665a] sm:text-[13px] sm:leading-[1.6] ${
                    isModal ? "line-clamp-1 sm:line-clamp-2" : ""
                  }`}
                >
                  <span className="font-medium text-[#444841]">Instruksi:</span> {prompt}
                </p>
              ) : null}
            </div>
          </div>

          {isModal ? (
            <button
              type="button"
              onClick={onClose}
              className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#c5c8be] bg-[#ffffff] text-[#55624d] transition-colors duration-300 hover:bg-[#f2f4ed]"
              aria-label="Tutup pratinjau"
              title="Tutup"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="grid min-w-0 grid-cols-3 gap-2 sm:gap-2.5">
          {[
            { label: "Struktur", value: `${sections.length} bagian` },
            { label: "Sitasi", value: citationCount > 0 ? `${citationCount} rujukan` : "Sesuai dokumen" },
            { label: "Ukuran PDF", value: formatFileSize(fileSize) },
          ].map((metric) => (
            <div
              key={metric.label}
              className="min-w-0 rounded-xl bg-[#f2f4ed] p-2.5 text-center text-[11px] text-[#5f665a] sm:p-3.5 sm:text-left sm:text-xs"
            >
              <p className="truncate text-[10px] font-semibold tracking-wide text-[#6a7463] uppercase sm:text-xs">
                {metric.label}
              </p>
              <p
                className="mt-1 truncate font-semibold text-[#42503d] tabular-meta sm:text-sm"
                title={metric.value}
              >
                {metric.value}
              </p>
            </div>
          ))}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {citationStyle ? (
            <span className="inline-flex items-center rounded-full bg-[#f2f4ed] px-3 py-1.5 text-[11px] font-medium text-[#55624d] sm:text-xs">
              Gaya: {citationStyle === "human" ? "/human" : citationStyle === "natural" ? "/natural" : "default"}
            </span>
          ) : null}

          <button
            type="button"
            onClick={handleCopy}
            disabled={!canCopy}
            className="focus-ring inline-flex items-center gap-1.5 rounded-full bg-[#55624d] px-3.5 py-2 text-[11px] font-semibold text-white transition-colors duration-300 hover:bg-[#46523f] disabled:cursor-not-allowed disabled:opacity-50 sm:gap-2 sm:px-4 sm:text-xs"
          >
            {copied ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            <span>{copied ? "Tersalin" : "Salin Hasil"}</span>
          </button>

          <button
            type="button"
            onClick={() => downloadText(`${baseName}.md`, text)}
            className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-[#c5c8be] bg-[#ffffff] px-3.5 py-2 text-[11px] font-medium text-[#444841] transition-colors duration-300 hover:bg-[#f2f4ed] sm:gap-2 sm:px-4 sm:text-xs"
          >
            <Download className="h-3.5 w-3.5 shrink-0 text-[#55624d]" aria-hidden="true" />
            <span>Unduh .md</span>
          </button>

          <button
            type="button"
            onClick={() => downloadText(`${baseName}.txt`, text)}
            className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-[#c5c8be] bg-[#ffffff] px-3.5 py-2 text-[11px] font-medium text-[#444841] transition-colors duration-300 hover:bg-[#f2f4ed] sm:gap-2 sm:px-4 sm:text-xs"
          >
            <Download className="h-3.5 w-3.5 shrink-0 text-[#55624d]" aria-hidden="true" />
            <span>Unduh .txt</span>
          </button>

          {!isModal && onExpand ? (
            <button
              type="button"
              onClick={onExpand}
              className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-[#c5c8be] bg-[#f2f4ed] px-3.5 py-2 text-[11px] font-medium text-[#42503d] transition-colors duration-300 hover:bg-[#e8eee2] sm:gap-2 sm:px-4 sm:text-xs"
            >
              <Maximize2 className="h-3.5 w-3.5 shrink-0 text-[#55624d]" aria-hidden="true" />
              <span>Buka Pratinjau</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-b border-[#e2e7dc] bg-[#fbfcf8] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="min-w-0 text-[11px] leading-snug text-[#5f665a] sm:text-xs">
          Buka bagian yang Anda butuhkan, atau lihat semuanya sekaligus.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAll}
            disabled={allOpen}
            className="focus-ring rounded-full border border-[#d4dacd] bg-white px-3 py-1.5 text-[11px] font-medium text-[#55624d] transition-colors duration-300 hover:bg-[#f2f4ed] disabled:opacity-45 sm:text-xs"
          >
            Buka Semua
          </button>
          <button
            type="button"
            onClick={closeAll}
            disabled={noneOpen}
            className="focus-ring rounded-full border border-[#d4dacd] bg-white px-3 py-1.5 text-[11px] font-medium text-[#55624d] transition-colors duration-300 hover:bg-[#f2f4ed] disabled:opacity-45 sm:text-xs"
          >
            Tutup Semua
          </button>
        </div>
      </div>

      <div
        className={
          isModal
            ? "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-3 sm:px-5 sm:py-4"
            : "min-w-0 px-3 py-3 sm:px-5 sm:py-4"
        }
      >
        <div className="min-w-0 space-y-2.5 sm:space-y-3">
          {sections.map((section, idx) => {
            const isOpen = Boolean(openIds[section.id]);
            const panelId = `panel-${section.id}-${mode}`;
            return (
              <div
                key={section.id}
                className={`min-w-0 overflow-hidden rounded-2xl border transition-colors duration-300 ${
                  isOpen ? "border-[#c9d6bf] bg-[#f6f8f2]" : "border-[#dde3d7] bg-[#fbfcf9]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggle(section.id)}
                  className="focus-ring flex w-full min-w-0 items-center justify-between gap-2.5 p-3 text-left sm:p-4"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                    <span
                      className={`inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-semibold tabular-meta sm:text-xs ${
                        isOpen ? "bg-[#d9e7cd] text-[#42503d]" : "bg-[#ecefe8] text-[#5f665a]"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 break-words font-display text-[15px] leading-snug font-semibold text-[#42503d] sm:text-base lg:text-lg">
                      {section.title}
                    </span>
                  </div>
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-transform duration-300 sm:h-9 sm:w-9 ${
                      isOpen
                        ? "rotate-180 border-[#c9d6bf] bg-[#eef3e8] text-[#55624d]"
                        : "border-[#d8ddd2] bg-white text-[#6a7463]"
                    }`}
                    aria-hidden="true"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </button>

                <div
                  className={`grid min-w-0 transition-all duration-300 ease-in-out ${
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="min-w-0 overflow-hidden">
                    <div id={panelId} className="min-w-0 border-t border-[#dde3d7] p-3 sm:p-4">
                      <div className="min-w-0 max-w-full text-[14px] leading-[1.65] break-words text-[#3f463d] sm:text-[15px] sm:leading-[1.7]">
                        <MarkdownText text={section.content} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MarkdownText({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => {
          const raw = typeof children === "string" ? children.trim() : "";
          if (/^[-*]\s+/.test(raw)) {
            return (
              <ul className="mb-3 ml-5 list-disc space-y-1.5 marker:text-[#7a8a72] last:mb-0">
                <li className="text-[14px] leading-[1.65] pl-1 break-words sm:text-[15px] sm:leading-[1.7]">{raw.replace(/^[-*]\s+/, "")}</li>
              </ul>
            );
          }
          return <p className="mb-3 min-w-0 max-w-prose text-[14px] leading-[1.65] break-words last:mb-0 sm:text-[15px] sm:leading-[1.7]">{children}</p>;
        },
        ul: ({ children }) => <ul className="mb-3 ml-5 min-w-0 max-w-full list-disc space-y-1.5 marker:text-[#7a8a72] last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-3 ml-5 min-w-0 max-w-full list-decimal space-y-1.5 marker:text-[#7a8a72] last:mb-0">{children}</ol>,
        li: ({ children }) => <li className="min-w-0 text-[14px] leading-[1.65] pl-1 break-words sm:text-[15px] sm:leading-[1.7]">{children}</li>,
        strong: ({ children }) => <strong className="font-semibold text-[#2f3a2c]">{children}</strong>,
        em: ({ children }) => <em className="text-[#4e584b]">{children}</em>,
        h1: ({ children }) => <h1 className="mb-3 mt-2 min-w-0 break-words font-display text-xl leading-snug font-semibold text-[#42503d] sm:text-2xl lg:text-[26px]">{children}</h1>,
        h2: ({ children }) => <h2 className="mb-3 mt-2 min-w-0 break-words font-display text-xl leading-snug font-semibold text-[#42503d] sm:text-2xl lg:text-[26px]">{children}</h2>,
        h3: ({ children }) => <h3 className="mb-2 mt-2 min-w-0 break-words font-display text-lg leading-snug font-semibold text-[#42503d] sm:text-xl">{children}</h3>,
        blockquote: ({ children }) => <blockquote className="my-3 min-w-0 break-words border-l-2 border-[#98a68e] pl-4 text-[#55604f]">{children}</blockquote>,
        code: ({ children }) => <code className="max-w-full rounded-md bg-[#ecefe8] px-1.5 py-0.5 font-mono text-[0.9em] text-[#42503d] break-words">{children}</code>,
        pre: ({ children }) => <pre className="my-3 max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-[#d8ddd2] bg-[#f2f4ed] p-3 text-[11px] leading-relaxed text-[#2f3a2c] sm:text-[12px]">{children}</pre>,
        table: ({ children }) => <div className="my-3 max-w-full overflow-x-auto overscroll-x-contain"><table className="min-w-full border-collapse text-left text-xs sm:text-[13px]">{children}</table></div>,
        th: ({ children }) => <th className="border-b border-[#cfd7c8] px-2 py-2 font-semibold text-[#42503d] break-words">{children}</th>,
        td: ({ children }) => <td className="border-b border-[#e1e6db] px-2 py-2 align-top text-[#444841] break-words">{children}</td>,
        a: ({ href, children }) => <a href={href} className="break-words text-[#55624d] underline decoration-[#98a68e] underline-offset-2 hover:decoration-[#55624d]">{children}</a>,
        hr: () => <hr className="my-4 border-[#d8ddd2]" />,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
