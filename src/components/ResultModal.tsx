"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AnalysisResultView } from "./AnalysisResultView";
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
  fileSize?: number;
  /** Identity for the displayed result (used to reset accordion state). */
  resultKey?: string | number;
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
  fileSize,
  resultKey,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center overflow-x-hidden p-2 sm:items-center sm:p-4 lg:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          aria-modal="true"
          role="dialog"
          aria-label="Pratinjau hasil analisis"
        >
          <motion.button
            type="button"
            aria-label="Tutup pratinjau"
            className="absolute inset-0 bg-[#191c18]/35 backdrop-blur-[2px]"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          <motion.div
            className="relative z-[71] flex max-h-[90dvh] w-[calc(100vw-1rem)] max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#d8ddd2] bg-[#f8faf3] shadow-[0_20px_60px_rgba(25,28,24,0.16)] sm:max-h-[88dvh] sm:w-[calc(100vw-2rem)]"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <AnalysisResultView
              mode="modal"
              fileName={fileName}
              timestamp={timestamp}
              text={text}
              modelUsed={modelUsed}
              citationStyle={citationStyle}
              prompt={prompt}
              fileSize={fileSize}
              onClose={onClose}
              resultKey={resultKey}
            />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
