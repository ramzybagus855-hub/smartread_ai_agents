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
  /** Identity for the displayed result (used to reset accordion state). */
  resultKey?: string | number;
}

const SPRING_SOFT = { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.8 };

export function ResultModal({
  open,
  onClose,
  fileName,
  timestamp,
  text,
  modelUsed,
  citationStyle,
  prompt,
  resultKey,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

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
          <motion.button
            type="button"
            aria-label="Tutup modal"
            className="absolute inset-0 bg-[#071A3D]/70 backdrop-blur-md"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />

          <motion.div
            className="relative z-[61] w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/18 border-t-white/30 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),rgba(7,26,61,0.78)_18%,rgba(7,26,61,0.86)_100%)] shadow-[0_24px_80px_rgba(3,10,28,0.55),inset_0_1px_0_rgba(255,255,255,0.20)]"
            initial={{ opacity: 0, y: 18, scale: 0.98, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 14, scale: 0.98, filter: "blur(4px)" }}
            transition={SPRING_SOFT}
          >
            <AnalysisResultView
              mode="modal"
              fileName={fileName}
              timestamp={timestamp}
              text={text}
              modelUsed={modelUsed}
              citationStyle={citationStyle}
              prompt={prompt}
              onClose={onClose}
              resultKey={resultKey}
            />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
