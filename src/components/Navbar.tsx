"use client";

import React from "react";
import { BookOpenCheck, Radio, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import type { BackendHealthStatus } from "@/lib/backend-client";

interface NavbarProps {
  health: BackendHealthStatus | null;
  checkingHealth: boolean;
  onRefreshHealth: () => void;
  apiBaseUrl: string;
}

export function Navbar({ health, checkingHealth, onRefreshHealth }: NavbarProps) {
  const isConnected = Boolean(health?.connected);

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#071A3D]/35 backdrop-blur-xl backdrop-saturate-[115%] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="min-w-0 flex items-center gap-3.5">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-white/20 border-t-white/30 bg-[linear-gradient(180deg,rgba(255,255,255,0.1),rgba(229,255,245,0.04))] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_8px_20px_rgba(3,10,28,0.18)] backdrop-blur-md">
            <div className="pointer-events-none absolute inset-x-2 top-0 h-px bg-white/35" />
            <BookOpenCheck className="h-[18px] w-[18px] text-[#E5FFF5]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="text-[17px] font-semibold tracking-[-0.02em] text-[#E5FFF5] sm:text-[19px]">SmartRead</h1>
              <span className="hidden text-[#E5FFF5]/25 sm:inline">/</span>
              <p className="truncate text-[11px] font-normal tracking-[0.01em] text-[#DDF7F2]/72 sm:text-xs">
                Baca dokumen, sintesis jawaban, cek sitasi
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="pill-outline inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] tabular-meta"
            title={isConnected ? "Backend terhubung" : health?.error || "Backend belum terhubung"}
            aria-live="polite"
          >
            <span className="relative flex h-2 w-2">
              {isConnected && !checkingHealth ? (
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#73D9C2]/45 animate-ping [animation-duration:2.4s]" />
              ) : null}
              <Radio
                className={`relative h-2 w-2 ${
                  checkingHealth ? "text-[#73D9C2]" : isConnected ? "text-[#73D9C2]" : "text-amber-200"
                }`}
              />
            </span>
            <span>{checkingHealth ? "Mengecek..." : isConnected ? "Online" : "Offline"}</span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            whileHover={{ y: -1 }}
            transition={{ type: "spring", stiffness: 420, damping: 28, mass: 0.6 }}
            onClick={onRefreshHealth}
            className="pill-outline btn-sheen focus-ring inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1] hover:border-[#E5FFF5]/35"
            aria-label="Periksa ulang koneksi backend"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingHealth ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </motion.button>
        </div>
      </div>
    </header>
  );
}
