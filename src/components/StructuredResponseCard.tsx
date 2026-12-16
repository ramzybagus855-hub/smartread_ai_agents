"use client";

import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  ListChecks,
} from "lucide-react";
import { parseSmartReadResponse } from "@/lib/smartread-parser";
import type { CitationSource, CitationStyle } from "@/lib/backend-client";

interface Props {
  text: string;
  isStreaming?: boolean;
  citationStyle?: CitationStyle;
  sources?: CitationSource[];
  error?: string;
}

function styleLabel(style?: CitationStyle) {
  if (style === "human") return "Gaya /human";
  if (style === "natural") return "Gaya /natural";
  return "Gaya default";
}

export function StructuredResponseCard({ text, isStreaming, citationStyle, sources = [], error }: Props) {
  const [copied, setCopied] = useState(false);
  const [showSources, setShowSources] = useState(true);
  const parsed = useMemo(() => parseSmartReadResponse(text || ""), [text]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore
    }
  };

  return (
    <div className="rounded-3xl border border-[#E5FFF5]/20 bg-[#071A3D]/55 backdrop-blur-md shadow-[0_10px_30px_rgba(3,10,28,0.2)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5FFF5]/10 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-[#E5FFF5]">Hasil Sintesis</p>
          <span className="inline-flex items-center rounded-full border border-[#16A6B6]/35 bg-[#16A6B6]/12 px-2.5 py-1 text-[10px] font-medium text-[#BFF7EA]">
            {styleLabel(citationStyle)}
          </span>
          {isStreaming ? (
            <span className="inline-flex items-center rounded-full border border-[#E5FFF5]/20 bg-[#E5FFF5]/[0.05] px-2.5 py-1 text-[10px] font-medium text-[#DDF7F2]/80">
              menyusun...
            </span>
          ) : null}
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => void copy()}
          disabled={!text}
          className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-[#E5FFF5]/25 bg-[#E5FFF5]/[0.05] px-3 py-1.5 text-[10px] font-medium text-[#DDF7F2]/90 hover:bg-[#E5FFF5]/[0.1] disabled:opacity-40"
        >
          {copied ? <Check className="h-3 w-3 text-[#73D9C2]" /> : <Copy className="h-3 w-3" />}
          {copied ? "Tersalin" : "Salin"}
        </motion.button>
      </div>

      <div className="px-4 py-4 sm:px-5 sm:py-5">
        {error ? (
          <div className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-200/25 bg-amber-200/10 px-3 py-2.5 text-xs font-normal text-amber-50">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {!text && isStreaming ? (
          <div className="max-w-3xl space-y-2 animate-pulse">
            <div className="h-3 w-4/5 rounded bg-[#E5FFF5]/10" />
            <div className="h-3 w-full rounded bg-[#E5FFF5]/10" />
            <div className="h-3 w-5/6 rounded bg-[#E5FFF5]/10" />
            <div className="h-3 w-2/3 rounded bg-[#E5FFF5]/10" />
          </div>
        ) : null}

        {parsed.kind === "structured_3part" ? (
          <div className="max-w-3xl space-y-5">
            <section>
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#16A6B6]/20 px-1.5 text-[10px] font-medium text-[#BFF7EA]">1</span>
                <h4 className="text-xs font-semibold tracking-wide text-[#73D9C2] uppercase">Inti Utama</h4>
              </div>
              <div className="rounded-2xl border border-[#E5FFF5]/10 bg-[#E5FFF5]/[0.03] px-4 py-3.5 text-[15px] leading-relaxed text-[#E5FFF5]/94 font-normal">
                <MarkdownText text={parsed.intiUtama || (isStreaming ? "..." : "")} />
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#16A6B6]/20 px-1.5 text-[10px] font-medium text-[#BFF7EA]">2</span>
                <h4 className="text-xs font-semibold tracking-wide text-[#73D9C2] uppercase">Poin Kunci</h4>
              </div>
              <div className="space-y-2.5">
                {(parsed.poinKunci.length ? parsed.poinKunci : (isStreaming ? ["Menyusun poin..."] : [])).map((p, i) => (
                  <div key={i} className="flex gap-3 rounded-2xl border border-[#E5FFF5]/10 bg-[#E5FFF5]/[0.03] px-4 py-3">
                    <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-[#73D9C2]" />
                    <div className="text-[15px] leading-relaxed text-[#E5FFF5]/90 font-normal">
                      <MarkdownText text={p} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#16A6B6]/20 px-1.5 text-[10px] font-medium text-[#BFF7EA]">3</span>
                <h4 className="text-xs font-semibold tracking-wide text-[#73D9C2] uppercase">Penjelasan Singkat Istilah</h4>
              </div>
              <div className="space-y-2.5">
                {parsed.istilah.length ? (
                  parsed.istilah.map((it, i) => (
                    <div key={i} className="rounded-2xl border border-[#E5FFF5]/10 bg-[#E5FFF5]/[0.03] px-4 py-3">
                      <div className="flex items-start gap-3">
                        <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-[#73D9C2]" />
                        <p className="text-[15px] leading-relaxed text-[#DDF7F2]/86 font-normal">
                          <span className="font-medium text-[#E5FFF5]">{it.term}: </span>
                          <span>{it.definition}</span>
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm font-normal text-[#DDF7F2]/60">
                    {isStreaming ? "Menyiapkan glosarium..." : "Tidak ada istilah khusus."}
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : text ? (
          <div className="max-w-3xl text-[15px] leading-relaxed text-[#E5FFF5]/92 font-normal">
            <MarkdownText text={text} />
          </div>
        ) : null}
      </div>

      {/* Sources panel */}
      <div className="border-t border-[#E5FFF5]/10 bg-[#071A3D]/25">
        <button
          type="button"
          onClick={() => setShowSources((v) => !v)}
          className="focus-ring flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#E5FFF5]/[0.02] sm:px-5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#E5FFF5]">Sumber Kutipan</span>
            <span className="inline-flex items-center rounded-full border border-[#73D9C2]/30 bg-[#73D9C2]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#BFF7EA]">
              {sources.length} sumber
            </span>
          </div>
          {showSources ? <ChevronUp className="h-4 w-4 text-[#DDF7F2]/70" /> : <ChevronDown className="h-4 w-4 text-[#DDF7F2]/70" />}
        </button>

        <AnimatePresence initial={false}>
          {showSources ? (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="px-4 pb-4 sm:px-5"
            >
              {sources.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {sources.map((s, idx) => {
                    const badge = s.id || `S${idx + 1}`;
                    const isEven = idx % 2 === 0;
                    return (
                      <div key={`${badge}-${idx}`} className="rounded-2xl border border-[#E5FFF5]/12 bg-[#E5FFF5]/[0.04] p-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                              isEven
                                ? "border-[#73D9C2]/35 bg-[#73D9C2]/15 text-[#D9FFF6]"
                                : "border-[#16A6B6]/35 bg-[#16A6B6]/15 text-[#CFF6F7]"
                            }`}
                          >
                            [{badge}]
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5FFF5]/20 bg-[#E5FFF5]/[0.04] px-2.5 py-0.5 text-[10px] font-medium text-[#DDF7F2]/88">
                            <FileText className="h-3 w-3 text-[#73D9C2]" />
                            Halaman {s.page}
                          </span>
                          {s.source_name ? (
                            <span className="truncate text-[10px] font-normal text-[#DDF7F2]/55" title={s.source_name}>
                              {s.source_name}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-2.5 text-[13px] leading-relaxed text-[#E5FFF5]/78 font-normal">
                          “{s.excerpt}”
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#E5FFF5]/15 bg-[#E5FFF5]/[0.02] px-4 py-3 text-[12px] font-normal text-[#DDF7F2]/62">
                  {isStreaming
                    ? "Sitasi akan muncul setelah konteks dokumen dipetakan..."
                    : "Belum ada sitasi untuk respons ini. Sitasi muncul saat jawaban diambil dari dokumen yang diunggah."}
                </div>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

function MarkdownText({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
        ul: ({ children }) => <ul className="ml-4 list-disc space-y-1.5">{children}</ul>,
        ol: ({ children }) => <ol className="ml-4 list-decimal space-y-1.5">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        strong: ({ children }) => <strong className="font-medium text-[#E5FFF5]">{children}</strong>,
        em: ({ children }) => <em className="text-[#DDF7F2]/90">{children}</em>,
        code: ({ children }) => <code className="rounded bg-[#E5FFF5]/10 px-1 py-0.5 font-mono text-[0.9em]">{children}</code>,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
