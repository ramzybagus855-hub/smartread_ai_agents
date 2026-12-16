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

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };
const SPRING_SOFT = { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.8 };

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

  const reveal = {
    hidden: { opacity: 0, y: 10, filter: "blur(4px)" },
    show: {
      opacity: 1,
      y: 0,
      filter: "blur(0px)",
      transition: SPRING_SOFT,
    },
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={SPRING_SOFT}
      className="overflow-hidden rounded-[26px] border border-white/14 border-t-white/25 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(7,26,61,0.52)_16%,rgba(7,26,61,0.58)_100%)] backdrop-blur-[16px] shadow-[0_18px_50px_rgba(3,10,28,0.28),0_1px_2px_rgba(3,10,28,0.2),inset_0_1px_0_rgba(255,255,255,0.18)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-[14px] font-semibold tracking-[-0.01em] text-[#E5FFF5]">Hasil Sintesis</p>
          <span className="inline-flex items-center rounded-full border border-[#16A6B6]/30 bg-[#16A6B6]/12 px-2.5 py-1 text-[10px] font-medium text-[#BFF7EA] tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            {styleLabel(citationStyle)}
          </span>
          {isStreaming ? (
            <span className="inline-flex items-center rounded-full border border-white/14 bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-[#DDF7F2]/78">
              <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#73D9C2]" />
              menyusun...
            </span>
          ) : null}
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          whileHover={{ y: -1 }}
          transition={SPRING}
          onClick={() => void copy()}
          disabled={!text}
          className="btn-sheen focus-ring inline-flex items-center gap-1.5 rounded-full border border-white/18 border-t-white/28 bg-white/[0.05] px-3 py-1.5 text-[10px] font-medium text-[#DDF7F2]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] hover:bg-white/[0.09] disabled:opacity-40"
        >
          {copied ? <Check className="h-3 w-3 text-[#73D9C2]" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Tersalin" : "Salin"}</span>
        </motion.button>
      </div>

      <div className="px-4 py-5 sm:px-6 sm:py-6">
        {error ? (
          <motion.div
            initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={SPRING_SOFT}
            className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200/20 bg-amber-200/[0.08] px-3.5 py-3 text-[12px] leading-[1.7] font-normal text-amber-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-100/90" />
            <span>{error}</span>
          </motion.div>
        ) : null}

        {!text && isStreaming ? (
          <div className="max-w-[68ch] space-y-2.5 animate-pulse">
            <div className="h-3 w-4/5 rounded-full bg-white/10" />
            <div className="h-3 w-full rounded-full bg-white/10" />
            <div className="h-3 w-5/6 rounded-full bg-white/10" />
            <div className="h-3 w-2/3 rounded-full bg-white/10" />
          </div>
        ) : null}

        {parsed.kind === "structured_3part" ? (
          <motion.div
            className="max-w-[68ch] space-y-6"
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: 0.02 } } }}
          >
            <motion.section variants={reveal}>
              <div className="mb-2.5 flex items-center gap-2.5">
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-[#73D9C2]/25 bg-[#16A6B6]/16 px-1.5 text-[10px] font-medium text-[#BFF7EA] tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">1</span>
                <h4 className="text-[11px] font-semibold tracking-[0.14em] text-[#73D9C2] uppercase">Inti Utama</h4>
              </div>
              <div className="rounded-2xl border border-white/10 border-t-white/15 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(229,255,245,0.02))] px-4 py-4 text-[15px] leading-[1.75] text-[#E5FFF5]/94 font-normal shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                <MarkdownText text={parsed.intiUtama || (isStreaming ? "..." : "")} />
              </div>
            </motion.section>

            <motion.section variants={reveal}>
              <div className="mb-2.5 flex items-center gap-2.5">
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-[#73D9C2]/25 bg-[#16A6B6]/16 px-1.5 text-[10px] font-medium text-[#BFF7EA] tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">2</span>
                <h4 className="text-[11px] font-semibold tracking-[0.14em] text-[#73D9C2] uppercase">Poin Kunci</h4>
              </div>
              <div className="space-y-2.5">
                {(parsed.poinKunci.length ? parsed.poinKunci : (isStreaming ? ["Menyusun poin..."] : [])).map((p, i) => (
                  <motion.div
                    key={`${i}-${p.slice(0, 24)}`}
                    variants={reveal}
                    className="flex gap-3 rounded-2xl border border-white/10 border-t-white/14 bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(229,255,245,0.018))] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                  >
                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#73D9C2]/10">
                      <ListChecks className="h-3.5 w-3.5 text-[#73D9C2]" />
                    </div>
                    <div className="min-w-0 text-[15px] leading-[1.75] text-[#E5FFF5]/90 font-normal">
                      <MarkdownText text={p} />
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.section>

            <motion.section variants={reveal}>
              <div className="mb-2.5 flex items-center gap-2.5">
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-[#73D9C2]/25 bg-[#16A6B6]/16 px-1.5 text-[10px] font-medium text-[#BFF7EA] tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">3</span>
                <h4 className="text-[11px] font-semibold tracking-[0.14em] text-[#73D9C2] uppercase">Penjelasan Singkat Istilah</h4>
              </div>
              <div className="space-y-2.5">
                {parsed.istilah.length ? (
                  parsed.istilah.map((it, i) => (
                    <motion.div
                      key={`${it.term}-${i}`}
                      variants={reveal}
                      className="rounded-2xl border border-white/10 border-t-white/14 bg-[linear-gradient(180deg,rgba(255,255,255,0.035),rgba(229,255,245,0.018))] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#73D9C2]/10">
                          <BookOpen className="h-3.5 w-3.5 text-[#73D9C2]" />
                        </div>
                        <p className="text-[15px] leading-[1.75] text-[#DDF7F2]/84 font-normal">
                          <span className="font-medium text-[#E5FFF5]">{it.term}</span>
                          <span className="mx-1.5 text-[#73D9C2]/50">—</span>
                          <span>{it.definition}</span>
                        </p>
                      </div>
                    </motion.div>
                  ))
                ) : (
                  <p className="text-sm font-normal leading-[1.75] text-[#DDF7F2]/55">
                    {isStreaming ? "Menyiapkan glosarium..." : "Tidak ada istilah khusus."}
                  </p>
                )}
              </div>
            </motion.section>
          </motion.div>
        ) : text ? (
          <motion.div
            initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={SPRING_SOFT}
            className="max-w-[68ch] text-[15px] leading-[1.75] text-[#E5FFF5]/92 font-normal"
          >
            <MarkdownText text={text} />
          </motion.div>
        ) : null}
      </div>

      {/* Sources panel */}
      <div className="border-t border-white/10 bg-[linear-gradient(180deg,rgba(7,26,61,0.18),rgba(7,26,61,0.28))]">
        <button
          type="button"
          onClick={() => setShowSources((v) => !v)}
          className="focus-ring flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.025] sm:px-6"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[12px] font-semibold tracking-[0.01em] text-[#E5FFF5]">Sumber Kutipan</span>
            <span className="inline-flex items-center rounded-full border border-[#73D9C2]/28 bg-[#73D9C2]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#BFF7EA] tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              {sources.length} sumber
            </span>
          </div>
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.03]">
            {showSources ? <ChevronUp className="h-4 w-4 text-[#DDF7F2]/70" /> : <ChevronDown className="h-4 w-4 text-[#DDF7F2]/70" />}
          </span>
        </button>

        <AnimatePresence initial={false}>
          {showSources ? (
            <motion.div
              initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: 4, filter: "blur(2px)" }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="px-4 pb-5 sm:px-6"
            >
              {sources.length > 0 ? (
                <motion.div
                  className="grid gap-3 md:grid-cols-2"
                  initial="hidden"
                  animate="show"
                  variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
                >
                  {sources.map((s, idx) => {
                    const badge = s.id || `S${idx + 1}`;
                    const isEven = idx % 2 === 0;
                    return (
                      <motion.div
                        key={`${badge}-${idx}`}
                        variants={reveal}
                        className="rounded-2xl border border-white/10 border-t-white/16 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(229,255,245,0.02))] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex min-w-7 items-center justify-center rounded-full px-2 py-0.5 text-[10px] font-medium border tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] ${
                              isEven
                                ? "border-[#73D9C2]/30 bg-[#73D9C2]/12 text-[#D9FFF6]"
                                : "border-[#16A6B6]/30 bg-[#16A6B6]/12 text-[#CFF6F7]"
                            }`}
                          >
                            [{badge}]
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.035] px-2.5 py-0.5 text-[10px] font-medium text-[#DDF7F2]/84 tabular-meta">
                            <FileText className="h-3 w-3 text-[#73D9C2]" />
                            Halaman {s.page}
                          </span>
                          {s.source_name ? (
                            <span className="truncate text-[10px] font-normal text-[#DDF7F2]/50" title={s.source_name}>
                              {s.source_name}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-2.5 text-[13px] leading-[1.75] text-[#E5FFF5]/76 font-normal">
                          “{s.excerpt}”
                        </p>
                      </motion.div>
                    );
                  })}
                </motion.div>
              ) : (
                <div className="rounded-2xl border border-dashed border-white/12 bg-white/[0.02] px-4 py-3.5 text-[12px] leading-[1.75] font-normal text-[#DDF7F2]/58">
                  {isStreaming
                    ? "Sitasi akan muncul setelah konteks dokumen dipetakan..."
                    : "Belum ada sitasi untuk respons ini. Sitasi muncul saat jawaban diambil dari dokumen yang diunggah."}
                </div>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function MarkdownText({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => <p className="mb-2.5 last:mb-0 leading-[1.75]">{children}</p>,
        ul: ({ children }) => <ul className="ml-4 list-disc space-y-1.5 marker:text-[#73D9C2]/70">{children}</ul>,
        ol: ({ children }) => <ol className="ml-4 list-decimal space-y-1.5 marker:text-[#73D9C2]/70">{children}</ol>,
        li: ({ children }) => <li className="leading-[1.75] pl-0.5">{children}</li>,
        strong: ({ children }) => <strong className="font-medium text-[#E5FFF5]">{children}</strong>,
        em: ({ children }) => <em className="text-[#DDF7F2]/90">{children}</em>,
        code: ({ children }) => <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.88em] text-[#D9FFF6]">{children}</code>,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
