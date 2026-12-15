"use client";

import React from "react";
import { BookOpenCheck, Radio, Sparkles } from "lucide-react";
import type { FlowHealthStatus } from "@/lib/langflow-client";

interface NavbarProps {
  health: FlowHealthStatus | null;
  checkingHealth: boolean;
  onRefreshHealth: () => void;
}

export function Navbar({
  health,
  checkingHealth,
  onRefreshHealth,
}: NavbarProps) {
  const isConnected = Boolean(health?.connected);

  return (
    <header className="sticky top-0 z-50 border-b border-[#466B8B]/30 bg-[#00002A]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <a
          href="#beranda"
          className="group flex items-center gap-3 focus:outline-none"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#8CB0CC]/40 bg-gradient-to-br from-[#1A3F75] to-[#0B1B3A] shadow-lg shadow-[#00002A]/60 transition group-hover:border-[#8CB0CC]">
            <BookOpenCheck className="h-5 w-5 text-[#D4E2EE]" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-[#EEF5FA]">
              SmartRead
            </span>
            <span className="block text-[11px] font-medium text-[#8CB0CC]">
              Asisten Baca Pintar
            </span>
          </div>
        </a>

        <nav className="hidden items-center gap-7 text-sm font-medium text-[#D4E2EE]/80 md:flex">
          <a
            href="#beranda"
            className="transition hover:text-[#EEF5FA]"
          >
            Beranda
          </a>
          <a
            href="#playground"
            className="transition hover:text-[#EEF5FA]"
          >
            Workspace AI
          </a>
          <a
            href="#cara-kerja"
            className="transition hover:text-[#EEF5FA]"
          >
            Arsitektur RAG
          </a>
          <a
            href="#fitur"
            className="transition hover:text-[#EEF5FA]"
          >
            Keunggulan
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onRefreshHealth}
            title={
              isConnected
                ? `Terhubung ke ${health?.flowName} (${health?.flowId})`
                : health?.error || "Klik untuk memeriksa ulang koneksi Langflow"
            }
            className="flex items-center gap-2 rounded-full border border-[#466B8B]/60 bg-[#0B1B3A]/90 px-3 py-1.5 text-xs font-medium text-[#D4E2EE] transition hover:border-[#8CB0CC]"
          >
            <Radio
              className={`h-3.5 w-3.5 ${
                checkingHealth
                  ? "animate-pulse text-[#8CB0CC]"
                  : isConnected
                    ? "text-emerald-400"
                    : "text-amber-300"
              }`}
            />
            <span className="hidden sm:inline">
              {checkingHealth
                ? "Memeriksa..."
                : isConnected
                  ? "Langflow Aktif"
                  : "Mode Offline"}
            </span>
          </button>

          <a
            href="#playground"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#466B8B] to-[#8CB0CC] px-4 py-2 text-xs font-semibold text-[#00002A] shadow-md shadow-[#00002A]/40 transition hover:brightness-110 sm:text-sm"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Mulai Baca</span>
          </a>
        </div>
      </div>
    </header>
  );
}
