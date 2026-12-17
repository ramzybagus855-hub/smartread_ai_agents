"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Sparkles,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { CitationStyle } from "@/lib/backend-client";

interface Props {
  open: boolean;
  onClose: () => void;
  fileName?: string;
  timestamp?: number | null;
  text: string;
  modelUsed?: string;
  citationStyle?: CitationStyle;
  prompt?: string;
}

type Section = { id: string; title: string; content: string };

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };
const SPRING_SOFT = { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.8 };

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

export function ResultModal({
  open,
  onClose,
  fileName,
  timestamp,
  text,
  modelUsed,
  citationStyle,
  prompt,
}: Props) {
  const [copied, setCopied] = useState(false);
  const sections = useMemo(() => splitMarkdownSections(text), [text]);
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const initial: Record<string, boolean> = {};
    sections.forEach((s, idx) => { initial[s.id] = idx === 0; });
    setOpenIds(initial);
  }, [open, sections]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const canCopy = Boolean(text && text.trim());
  const allOpen = sections.length > 0 && sections.every((s) => openIds[s.id]);
  const noneOpen = sections.length > 0 && sections.every((s) => !openIds[s.id]);

  const toggle = (id: string) => setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const openAll = () => {
    const next: Record<string, boolean> = {};
    sections.forEach((s) => { next[s.id] = true; });
    setOpenIds(next);
  };
  const closeAll = () => {
    const next: Record<string, boolean> = {};
    sections.forEach((s) => { next[s.id] = false; });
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

  return (
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-modal="true" role="dialog">
          <motion.button type="button" aria-label="Tutup modal" className="absolute inset-0 bg-[#071A3D]/70 backdrop-blur-md"
            onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />

          <motion.div
            className="relative z-[61] w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/18 border-t-white/30 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(7,26,61,0.78)_18%,rgba(7,26,61,0.86)_100%)] shadow-[0_24px_80px_rgba(3,10,28,0.55),inset_0_1px_0_rgba(255,255,255,0.20)]"
            initial={{ opacity: 0, y: 18, scale: 0.98, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 14, scale: 0.98, filter: "blur(4px)" }}
            transition={SPRING_SOFT}
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0 space-y-2">
                <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Hasil Analisis Dokumen</p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium text-[#E5FFF5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                    <FileText className="h-4 w-4 shrink-0 text-[#73D9C2]" />
                    <span className="truncate">{fileName || "Dokumen"}</span>
                  </span>
                  {modelUsed ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#73D9C2]/28 bg-[#73D9C2]/10 px-3 py-1.5 text-[11px] font-medium text-[#BFF7EA] tabular-meta">
                      <Sparkles className="h-3.5 w-3.5" />
                      {modelUsed}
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
                {prompt ? <p className="max-w-3xl text-[12px] leading-relaxed text-[#DDF7F2]/62 line-clamp-2">Instruksi: {prompt}</p> : null}
              </div>

              <div className="flex items-center gap-2">
                <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
                  onClick={handleCopy} disabled={!canCopy}
                  className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 border-t-white/28 bg-white/[0.06] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] hover:bg-white/[0.10] disabled:opacity-50">
                  {copied ? <Check className="h-4 w-4 text-[#73D9C2]" /> : <Copy className="h-4 w-4 text-[#73D9C2]" />}
                  <span>{copied ? "Tersalin!" : "Salin Hasil"}</span>
                </motion.button>

                <div className="hidden sm:flex items-center gap-2">
                  <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
                    onClick={() => downloadText(`${baseName}.md`, text)}
                    className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] hover:bg-white/[0.10]">
                    <Download className="h-4 w-4 text-[#73D9C2]" />
                    <span>Unduh .MD</span>
                  </motion.button>
                  <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
                    onClick={() => downloadText(`${baseName}.txt`, text)}
                    className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] hover:bg-white/[0.10]">
                    <Download className="h-4 w-4 text-[#73D9C2]" />
                    <span>Unduh .TXT</span>
                  </motion.button>
                </div>

                <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1, rotate: 90 }} transition={SPRING}
                  onClick={onClose}
                  className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/18 bg-white/[0.04] text-[#DDF7F2]/85 hover:bg-white/[0.10] hover:text-[#E5FFF5]"
                  aria-label="Tutup" title="Tutup (Esc)">
                  <X className="h-5 w-5" />
                </motion.button>
              </div>
            </div>

            {/* Mobile download row */}
            <div className="flex gap-2 border-b border-white/10 px-4 py-3 sm:hidden">
              <button type="button" onClick={() => downloadText(`${baseName}.md`, text)}
                className="focus-ring inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-3 py-2 text-[12px] font-medium text-[#E5FFF5]">
                <Download className="h-4 w-4 text-[#73D9C2]" /> .MD
              </button>
              <button type="button" onClick={() => downloadText(`${baseName}.txt`, text)}
                className="focus-ring inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-white/18 bg-white/[0.04] px-3 py-2 text-[12px] font-medium text-[#E5FFF5]">
                <Download className="h-4 w-4 text-[#73D9C2]" /> .TXT
              </button>
            </div>

            {/* Accordion controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-2 text-[12px] text-[#DDF7F2]/70">
                <BookOpen className="h-4 w-4 text-[#73D9C2]" />
                <span>{sections.length} bagian hasil analisis</span>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={openAll} disabled={allOpen}
                  className="focus-ring rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-white/[0.08] disabled:opacity-40">
                  Buka Semua
                </button>
                <button type="button" onClick={closeAll} disabled={noneOpen}
                  className="focus-ring rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-white/[0.08] disabled:opacity-40">
                  Tutup Semua
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="max-h-[72vh] overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              <div className="space-y-3">
                {sections.map((section, idx) => {
                  const isOpen = Boolean(openIds[section.id]);
                  return (
                    <div key={section.id} className={`overflow-hidden rounded-2xl border transition-colors duration-200 ${isOpen ? "border-[#16A6B6]/35 bg-[#16A6B6]/[0.06]" : "border-white/12 bg-white/[0.03] hover:bg-white/[0.05]"}`}>
                      <button type="button" onClick={() => toggle(section.id)}
                        className="focus-ring flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
                        aria-expanded={isOpen} aria-controls={`panel-${section.id}`}>
                        <div className="flex min-w-0 items-center gap-3">
                          <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1.5 text-[10px] font-semibold tabular-meta ${isOpen ? "border-[#73D9C2]/35 bg-[#73D9C2]/15 text-[#BFF7EA]" : "border-white/15 bg-white/[0.04] text-[#DDF7F2]/70"}`}>
                            {idx + 1}
                          </span>
                          <span className={`truncate text-[14px] font-semibold tracking-[-0.01em] ${isOpen ? "text-[#EFFFF9]" : "text-[#E5FFF5]/92"}`}>
                            {section.title}
                          </span>
                        </div>
                        <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${isOpen ? "border-[#73D9C2]/30 bg-[#73D9C2]/10 text-[#73D9C2]" : "border-white/12 bg-white/[0.03] text-[#DDF7F2]/70"}`}>
                          <ChevronDown className="h-4 w-4" />
                        </motion.span>
                      </button>

                      <div className={`grid transition-all duration-300 ease-in-out ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                        <div className="overflow-hidden">
                          <div id={`panel-${section.id}`} className="border-t border-white/10 px-4 py-4 sm:px-5">
                            <div className="prose-invert max-w-none text-[14px] leading-[1.8] text-[#E5FFF5]/90">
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
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function MarkdownText({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-3 last:mb-0 leading-[1.8]">{children}</p>,
        ul: ({ children }) => <ul className="mb-3 ml-5 list-disc space-y-1.5 marker:text-[#73D9C2]/75 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-3 ml-5 list-decimal space-y-1.5 marker:text-[#73D9C2]/75 last:mb-0">{children}</ol>,
        li: ({ children }) => <li className="leading-[1.8] pl-0.5">{children}</li>,
        strong: ({ children }) => <strong className="font-semibold text-[#F2FFFB]">{children}</strong>,
        em: ({ children }) => <em className="text-[#DDF7F2]/92">{children}</em>,
        h1: ({ children }) => <h1 className="mb-3 mt-2 text-xl font-semibold text-[#F2FFFB]">{children}</h1>,
        h2: ({ children }) => <h2 className="mb-3 mt-2 text-lg font-semibold text-[#F2FFFB]">{children}</h2>,
        h3: ({ children }) => <h3 className="mb-2 mt-2 text-base font-semibold text-[#F2FFFB]">{children}</h3>,
        blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-[#73D9C2]/40 pl-4 text-[#DDF7F2]/82">{children}</blockquote>,
        code: ({ children }) => <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.88em] text-[#D9FFF6]">{children}</code>,
        pre: ({ children }) => <pre className="my-3 overflow-x-auto rounded-xl border border-white/10 bg-[#071A3D]/55 p-3 text-[12px] leading-relaxed">{children}</pre>,
        table: ({ children }) => <div className="my-3 overflow-x-auto"><table className="min-w-full border-collapse text-left text-[13px]">{children}</table></div>,
        th: ({ children }) => <th className="border-b border-white/15 px-2 py-2 font-semibold text-[#F2FFFB]">{children}</th>,
        td: ({ children }) => <td className="border-b border-white/10 px-2 py-2 align-top text-[#E5FFF5]/88">{children}</td>,
        a: ({ href, children }) => <a href={href} className="text-[#73D9C2] underline decoration-[#73D9C2]/40 underline-offset-2 hover:decoration-[#73D9C2]">{children}</a>,
        hr: () => <hr className="my-4 border-white/10" />,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
