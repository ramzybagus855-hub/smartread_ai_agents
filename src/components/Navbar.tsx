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
    <header className="sticky top-0 z-50 border-b border-[#E5FFF5]/10 bg-[#071A3D]/25 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="min-w-0 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#E5FFF5]/25 bg-[#E5FFF5]/[0.06] backdrop-blur-md">
            <BookOpenCheck className="h-5 w-5 text-[#E5FFF5]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h1 className="text-base font-semibold tracking-tight text-[#E5FFF5] sm:text-lg">SmartRead</h1>
              <span className="hidden text-[#E5FFF5]/35 sm:inline">•</span>
              <p className="truncate text-[11px] font-normal text-[#DDF7F2]/78 sm:text-xs">
                Baca dokumen, sintesis jawaban, cek sitasi
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="pill-outline inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5]"
            title={isConnected ? "Backend terhubung" : health?.error || "Backend belum terhubung"}
            aria-live="polite"
          >
            <span className="relative flex h-2 w-2">
              {isConnected && !checkingHealth ? (
                <span className="absolute inline-flex h-full w-full rounded-full bg-[#73D9C2]/50" />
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
            whileTap={{ scale: 0.98 }}
            onClick={onRefreshHealth}
            className="pill-outline focus-ring inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1]"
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
