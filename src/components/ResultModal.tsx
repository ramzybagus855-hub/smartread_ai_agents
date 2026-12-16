"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, FileText, X } from "lucide-react";
import { StructuredResponseCard } from "./StructuredResponseCard";
import type { CitationSource, CitationStyle } from "@/lib/backend-client";

interface Props {
  open: boolean;
  onClose: () => void;
  filename?: string;
  timestamp?: number | null;
  text: string;
  citationStyle?: CitationStyle;
  sources?: CitationSource[];
  error?: string;
}

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };
const SPRING_SOFT = { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.8 };

function formatDateTime(ts?: number | null) {
  if (!ts) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function ResultModal({
  open,
  onClose,
  filename,
  timestamp,
  text,
  citationStyle,
  sources = [],
  error,
}: Props) {
  const [copied, setCopied] = useState(false);
  const canCopy = useMemo(() => Boolean(text && text.trim().length > 0), [text]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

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

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end justify-center p-3 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          aria-modal="true"
          role="dialog"
        >
          {/* Backdrop */}
          <motion.button
            type="button"
            aria-label="Tutup modal"
            className="absolute inset-0 bg-[#071A3D]/70 backdrop-blur-md"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          {/* Panel */}
          <motion.div
            className="relative z-[61] w-full max-w-4xl overflow-hidden rounded-[28px] border border-white/18 border-t-white/30 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(7,26,61,0.74)_18%,rgba(7,26,61,0.82)_100%)] shadow-[0_24px_80px_rgba(3,10,28,0.55),inset_0_1px_0_rgba(255,255,255,0.20)]"
            initial={{ opacity: 0, y: 18, scale: 0.98, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 14, scale: 0.98, filter: "blur(4px)" }}
            transition={SPRING_SOFT}
          >
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0 space-y-2">
                <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">
                  Hasil Analisis
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-[12px] font-medium text-[#E5FFF5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                    <FileText className="h-4 w-4 shrink-0 text-[#73D9C2]" />
                    <span className="truncate">{filename || "Dokumen"}</span>
                  </span>
                  <span className="inline-flex items-center rounded-full border border-[#16A6B6]/30 bg-[#16A6B6]/12 px-3 py-1.5 text-[11px] font-medium text-[#BFF7EA] tabular-meta">
                    {formatDateTime(timestamp)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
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
                  whileHover={{ y: -1, rotate: 90 }}
                  transition={SPRING}
                  onClick={onClose}
                  className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/18 bg-white/[0.04] text-[#DDF7F2]/85 hover:bg-white/[0.10] hover:text-[#E5FFF5]"
                  aria-label="Tutup"
                  title="Tutup"
                >
                  <X className="h-5 w-5" />
                </motion.button>
              </div>
            </div>

            {/* Content (scrollable) */}
            <div className="max-h-[75vh] overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
              <StructuredResponseCard
                text={text}
                citationStyle={citationStyle}
                sources={sources}
                error={error}
              />
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
