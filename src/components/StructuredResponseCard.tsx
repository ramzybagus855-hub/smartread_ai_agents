"use client";

import React, { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  BookOpen,
  Check,
  Code2,
  Compass,
  Copy,
  HelpCircle,
  LayoutGrid,
  ListChecks,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { parseSmartReadResponse } from "@/lib/smartread-parser";

interface StructuredResponseCardProps {
  text: string;
  isStreaming?: boolean;
  onRequestAnalogy?: (term: string) => void;
}

export function StructuredResponseCard({
  text,
  isStreaming = false,
  onRequestAnalogy,
}: StructuredResponseCardProps) {
  const [rawMode, setRawMode] = useState(false);
  const [copied, setCopied] = useState(false);

  const parsed = useMemo(() => parseSmartReadResponse(text), [text]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!text.trim() && isStreaming) {
    return (
      <div className="flex items-center gap-2.5 rounded-2xl border border-[#466B8B]/40 bg-[#0B1B3A]/90 px-4 py-3 text-sm text-[#8CB0CC]">
        <Sparkles className="h-4 w-4 animate-spin" />
        <span>Menyusun jawaban terstruktur...</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#466B8B]/50 bg-[#1A3F75]/55 px-2.5 py-0.5 text-[11px] font-semibold text-[#8CB0CC]">
            <Sparkles className="h-3 w-3" />
            Asisten Baca Pintar
          </span>
          {parsed.kind === "structured_3part" && (
            <span className="rounded-full bg-[#466B8B]/30 px-2 py-0.5 text-[10px] font-medium text-[#D4E2EE]">
              Format 3 Bagian
            </span>
          )}
          {parsed.kind === "not_found" && (
            <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-200">
              Guardrail Anti-Halusinasi
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {parsed.kind === "structured_3part" && (
            <button
              type="button"
              onClick={() => setRawMode((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#466B8B]/45 bg-[#0B1B3A]/80 px-2.5 py-1 text-[11px] font-medium text-[#D4E2EE]/80 transition hover:border-[#8CB0CC] hover:text-[#EEF5FA]"
            >
              {rawMode ? (
                <>
                  <LayoutGrid className="h-3 w-3" />
                  <span>Kartu</span>
                </>
              ) : (
                <>
                  <Code2 className="h-3 w-3" />
                  <span>Markdown</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-lg border border-[#466B8B]/45 bg-[#0B1B3A]/80 px-2.5 py-1 text-[11px] font-medium text-[#D4E2EE]/80 transition hover:border-[#8CB0CC] hover:text-[#EEF5FA]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Salin</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Body */}
      {rawMode || parsed.kind === "followup_freeform" ? (
        <div className="max-w-none space-y-2 rounded-2xl border border-[#466B8B]/45 bg-[#0B1B3A]/90 p-4 text-sm leading-relaxed text-[#D4E2EE] [&_code]:rounded [&_code]:bg-[#1A3F75]/60 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_h1]:text-base [&_h1]:font-bold [&_h1]:text-[#EEF5FA] [&_h2]:text-sm [&_h2]:font-bold [&_h2]:text-[#EEF5FA] [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-[#8CB0CC] [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold [&_strong]:text-[#EEF5FA] [&_ul]:list-disc [&_ul]:pl-5">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
        </div>
      ) : parsed.kind === "not_found" ? (
        <div className="rounded-2xl border border-[#8CB0CC]/45 bg-[#1A3F75]/45 p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#00002A]/70 text-[#8CB0CC]">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#EEF5FA]">
                Informasi Tidak Ditemukan di Dokumen
              </h4>
              <p className="mt-1 text-sm leading-relaxed text-[#D4E2EE]/90">
                {parsed.message}
              </p>
              <p className="mt-2.5 text-xs text-[#8CB0CC]">
                Tip: Pastikan dokumen terkait sudah diunggah ke Astra DB di
                panel sebelah kiri, atau gunakan kata kunci topik yang tertulis
                di dalam dokumen.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Bagian 1: Inti Utama */}
          {parsed.intiUtama && (
            <div className="rounded-2xl border border-[#8CB0CC]/40 bg-gradient-to-br from-[#1A3F75]/80 to-[#0E2448]/95 p-4 shadow-md shadow-[#00002A]/40">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#8CB0CC] uppercase">
                <Compass className="h-4 w-4" />
                <span>1. Inti Utama</span>
              </div>
              <div className="mt-2 text-sm leading-relaxed text-[#EEF5FA]">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {parsed.intiUtama}
                </ReactMarkdown>
              </div>
            </div>
          )}

          {/* Bagian 2: Poin Kunci */}
          {parsed.poinKunci.length > 0 && (
            <div className="rounded-2xl border border-[#466B8B]/55 bg-[#0B1B3A]/90 p-4">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#8CB0CC] uppercase">
                <ListChecks className="h-4 w-4" />
                <span>2. Poin Kunci</span>
              </div>
              <ul className="mt-3 space-y-2.5">
                {parsed.poinKunci.map((point, idx) => (
                  <li
                    key={`${idx}-${point.slice(0, 20)}`}
                    className="flex items-start gap-3 rounded-xl border border-[#466B8B]/30 bg-[#1A3F75]/25 px-3 py-2.5 text-sm leading-relaxed text-[#D4E2EE]"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#466B8B]/60 font-mono text-[11px] font-bold text-[#EEF5FA]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 [&_strong]:font-semibold [&_strong]:text-[#EEF5FA]">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {point}
                      </ReactMarkdown>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Bagian 3: Penjelasan Singkat Istilah (Glosarium Interaktif) */}
          {parsed.istilah.length > 0 && (
            <div className="rounded-2xl border border-[#8CB0CC]/45 bg-[#D4E2EE] p-4 text-[#00002A]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#1A3F75] uppercase">
                  <BookOpen className="h-4 w-4" />
                  <span>3. Penjelasan Singkat Istilah</span>
                </div>
                <span className="text-[11px] font-medium text-[#1A3F75]/80">
                  Klik istilah untuk minta analogi
                </span>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {parsed.istilah.map((item, idx) => (
                  <div
                    key={`${idx}-${item.term}`}
                    className="flex flex-col justify-between rounded-xl border border-[#466B8B]/30 bg-[#EEF5FA]/85 p-3 transition hover:border-[#1A3F75]"
                  >
                    <div>
                      <div className="inline-block rounded-md bg-[#1A3F75] px-2 py-0.5 text-xs font-bold text-[#EEF5FA]">
                        {item.term}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#00002A]/90">
                        {item.definition}
                      </p>
                    </div>

                    {onRequestAnalogy && !isStreaming && (
                      <button
                        type="button"
                        onClick={() => onRequestAnalogy(item.term)}
                        className="mt-2.5 inline-flex items-center gap-1 self-start text-[11px] font-semibold text-[#1A3F75] underline-offset-2 hover:underline"
                      >
                        <HelpCircle className="h-3 w-3" />
                        <span>Minta analogi sederhana</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
