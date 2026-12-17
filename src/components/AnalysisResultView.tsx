"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Maximize2,
  Sparkles,
  X,
} from "lucide-react";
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
  onClose?: () => void;
  onExpand?: () => void;
  /** When this value changes, accordion state resets to default (first panel open). */
  resultKey?: string | number;
  /** When false (inline mode), allow content to grow naturally without internal scroll cap. */
  maxBodyHeight?: boolean;
}

type Section = { id: string; title: string; content: string };

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };

function formatDateTime(ts?: number | null) {
  if (!ts) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString("id-ID");
  }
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

  // Intro before first heading (if meaningful)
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

export function AnalysisResultView({
  mode,
  fileName,
  timestamp,
  text,
  modelUsed,
  citationStyle,
  prompt,
  onClose,
  onExpand,
  resultKey,
}: AnalysisResultViewProps) {
  const [copied, setCopied] = useState(false);
  const sections = useMemo(() => splitMarkdownSections(text), [text]);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() => defaultOpenIds(sections));

  // Reset accordion state (only first panel open) when result identity/content changes.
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

  return (
    <div className={isModal ? "" : "glass-panel rounded-[28px] overflow-hidden"}>
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-white/10 px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Hasil Analisis Dokumen</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium text-[#E5FFF5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                <FileText className="h-4 w-4 shrink-0 text-[#73D9C2]" />
                <span className="truncate max-w-[220px] sm:max-w-[360px]">{fileName || "Dokumen"}</span>
              </span>
              {modelUsed ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#73D9C2]/28 bg-[#73D9C2]/10 px-3 py-1.5 text-[11px] font-medium text-[#BFF7EA] tabular-meta">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="break-words">{modelUsed}</span>
                </span>
              ) : null}
              <span className="inline-flex items-center rounded-full border border-[#16A6B6]/30 bg-[#16A6B6]/12 px-3 py-1.5 text-[11px] font-medium text-[#BFF7EA] tabular-meta">
                {formatDateTime(timestamp)}
              </span>
              {citationStyle ? (
                <span className="inline-flex items-center rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#DDF7F2]/80 tabular-meta">
                  gaya: {citationStyle}
                </span>
              ) : null}
            </div>
            {prompt ? <p className="max-w-3xl text-[12px] leading-relaxed text-[#DDF7F2]/62 break-words">Instruksi: {prompt}</p> : null}
          </div>

          {isModal ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              whileHover={{ y: -1, rotate: 90 }}
              transition={SPRING}
              onClick={onClose}
              className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/18 bg-white/[0.04] text-[#DDF7F2]/85 hover:bg-white/[0.10] hover:text-[#E5FFF5]"
              aria-label="Tutup"
              title="Tutup (Esc)"
            >
              <X className="h-5 w-5" />
            </motion.button>
          ) : null}
        </div>

        {/* Action bar */}
        <div className="flex flex-wrap items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            whileHover={{ y: -1 }}
            transition={SPRING}
            onClick={handleCopy}
            disabled={!canCopy}
            className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 border-t-white/28 bg-white/[0.06] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] hover:bg-white/[0.10] disabled:opacity-50"
          >
            {copied ? <Check className="h-4 w-4 text-[#73D9C2]" /> : <Copy className="h-4 w-4 text-[#73D9C2]" />}
            <span>{copied ? "Tersalin!" : "Salin Hasil"}</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            whileHover={{ y: -1 }}
            transition={SPRING}
            onClick={() => downloadText(`${baseName}.md`, text)}
            className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] hover:bg-white/[0.10]"
          >
            <Download className="h-4 w-4 text-[#73D9C2]" />
            <span>Unduh .MD</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            whileHover={{ y: -1 }}
            transition={SPRING}
            onClick={() => downloadText(`${baseName}.txt`, text)}
            className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] hover:bg-white/[0.10]"
          >
            <Download className="h-4 w-4 text-[#73D9C2]" />
            <span>Unduh .TXT</span>
          </motion.button>

          {!isModal && onExpand ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              whileHover={{ y: -1 }}
              transition={SPRING}
              onClick={onExpand}
              className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-[#73D9C2]/28 bg-[#16A6B6]/[0.10] px-3.5 py-2 text-[12px] font-medium text-[#D9FFF6] hover:bg-[#16A6B6]/[0.16]"
            >
              <Maximize2 className="h-4 w-4 text-[#73D9C2]" />
              <span>Perbesar / Lihat di Pop-Up</span>
            </motion.button>
          ) : null}
        </div>
      </div>

      {/* Accordion controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 text-[12px] text-[#DDF7F2]/70">
          <BookOpen className="h-4 w-4 text-[#73D9C2]" />
          <span>{sections.length} bagian hasil analisis</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAll}
            disabled={allOpen}
            className="focus-ring rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-white/[0.08] disabled:opacity-40"
          >
            Buka Semua
          </button>
          <button
            type="button"
            onClick={closeAll}
            disabled={noneOpen}
            className="focus-ring rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-white/[0.08] disabled:opacity-40"
          >
            Tutup Semua
          </button>
        </div>
      </div>

      {/* Content */}
      <div className={isModal ? "max-h-[72vh] overflow-y-auto px-4 py-4 sm:px-6 sm:py-5" : "px-4 py-4 sm:px-6 sm:py-5"}>
        <div className="space-y-3">
          {sections.map((section, idx) => {
            const isOpen = Boolean(openIds[section.id]);
            return (
              <div
                key={section.id}
                className={`overflow-hidden rounded-2xl border transition-colors duration-200 ${isOpen ? "border-[#16A6B6]/35 bg-[#16A6B6]/[0.06]" : "border-white/12 bg-white/[0.03] hover:bg-white/[0.05]"}`}
              >
                <button
                  type="button"
                  onClick={() => toggle(section.id)}
                  className="focus-ring flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                  aria-expanded={isOpen}
                  aria-controls={`panel-${section.id}-${mode}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1.5 text-[10px] font-semibold tabular-meta ${isOpen ? "border-[#73D9C2]/35 bg-[#73D9C2]/15 text-[#BFF7EA]" : "border-white/15 bg-white/[0.04] text-[#DDF7F2]/70"}`}
                    >
                      {idx + 1}
                    </span>
                    <span className={`truncate text-[14px] font-semibold tracking-[-0.01em] ${isOpen ? "text-[#EFFFF9]" : "text-[#E5FFF5]/92"}`}>
                      {section.title}
                    </span>
                  </div>
                  <motion.span
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${isOpen ? "border-[#73D9C2]/30 bg-[#73D9C2]/10 text-[#73D9C2]" : "border-white/12 bg-white/[0.03] text-[#DDF7F2]/70"}`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </motion.span>
                </button>

                <div className={`grid transition-all duration-300 ease-in-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                  <div className="overflow-hidden">
                    <div id={`panel-${section.id}-${mode}`} className="border-t border-white/10 px-4 py-4 sm:px-5">
                      <div className="prose-invert max-w-none text-[14px] leading-[1.8] text-[#E5FFF5]/90 break-words">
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
        p: ({ children }) => <p className="mb-3 last:mb-0 leading-[1.8] break-words">{children}</p>,
        ul: ({ children }) => <ul className="mb-3 ml-5 list-disc space-y-1.5 marker:text-[#73D9C2]/75 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-3 ml-5 list-decimal space-y-1.5 marker:text-[#73D9C2]/75 last:mb-0">{children}</ol>,
        li: ({ children }) => <li className="leading-[1.8] pl-0.5 break-words">{children}</li>,
        strong: ({ children }) => <strong className="font-semibold text-[#F2FFFB]">{children}</strong>,
        em: ({ children }) => <em className="text-[#DDF7F2]/92">{children}</em>,
        h1: ({ children }) => <h1 className="mb-3 mt-2 text-xl font-semibold text-[#F2FFFB] break-words">{children}</h1>,
        h2: ({ children }) => <h2 className="mb-3 mt-2 text-lg font-semibold text-[#F2FFFB] break-words">{children}</h2>,
        h3: ({ children }) => <h3 className="mb-2 mt-2 text-base font-semibold text-[#F2FFFB] break-words">{children}</h3>,
        blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-[#73D9C2]/40 pl-4 text-[#DDF7F2]/82 break-words">{children}</blockquote>,
        code: ({ children }) => <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.88em] text-[#D9FFF6] break-words">{children}</code>,
        pre: ({ children }) => <pre className="my-3 overflow-x-auto rounded-xl border border-white/10 bg-[#071A3D]/55 p-3 text-[12px] leading-relaxed">{children}</pre>,
        table: ({ children }) => <div className="my-3 overflow-x-auto"><table className="min-w-full border-collapse text-left text-[13px]">{children}</table></div>,
        th: ({ children }) => <th className="border-b border-white/15 px-2 py-2 font-semibold text-[#F2FFFB]">{children}</th>,
        td: ({ children }) => <td className="border-b border-white/10 px-2 py-2 align-top text-[#E5FFF5]/88 break-words">{children}</td>,
        a: ({ href, children }) => <a href={href} className="text-[#73D9C2] underline decoration-[#73D9C2]/40 underline-offset-2 hover:decoration-[#73D9C2] break-words">{children}</a>,
        hr: () => <hr className="my-4 border-white/10" />,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
