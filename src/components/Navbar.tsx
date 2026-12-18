"use client";

import React from "react";
import { BookOpen, RefreshCw } from "lucide-react";
import type { BackendHealthStatus } from "@/lib/backend-client";

interface NavbarProps {
  health: BackendHealthStatus | null;
  checkingHealth: boolean;
  onRefreshHealth: () => void;
  apiBaseUrl: string;
}

export function Navbar({ health, checkingHealth, onRefreshHealth }: NavbarProps) {
  const isConnected = Boolean(health?.connected);
  const statusLabel = checkingHealth ? "Memeriksa..." : isConnected ? "Terhubung" : "Tidak terhubung";
  const statusTitle = checkingHealth
    ? "Sedang memeriksa koneksi layanan"
    : isConnected
      ? "Layanan analisis siap digunakan"
      : health?.error || "Layanan belum terhubung";

  return (
    <header className="sticky top-0 z-50 border-b border-[#d8ddd2] bg-[#f8faf3]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <a href="#workspace" className="inline-flex min-w-0 items-center gap-3 rounded-md focus-ring">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#55624d] text-[#ffffff]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-[28px] leading-none font-semibold tracking-[-0.01em] text-[#55624d]">
              SmartRead
            </span>
            <span className="mt-1 block text-[11px] font-medium tracking-[0.14em] text-[#5f665a] uppercase">
              Asisten Baca Pintar
            </span>
          </span>
        </a>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-7 md:flex">
          <a href="#workspace" className="text-sm font-medium text-[#55624d] transition-colors duration-300 hover:text-[#191c18] focus-ring rounded-sm">
            Workspace
          </a>
          <a href="#hasil" className="text-sm font-medium text-[#5f665a] transition-colors duration-300 hover:text-[#55624d] focus-ring rounded-sm">
            Hasil Analisis
          </a>
          <a href="#keunggulan" className="text-sm font-medium text-[#5f665a] transition-colors duration-300 hover:text-[#55624d] focus-ring rounded-sm">
            Keunggulan
          </a>
          <a href="#riwayat" className="text-sm font-medium text-[#5f665a] transition-colors duration-300 hover:text-[#55624d] focus-ring rounded-sm">
            Riwayat Lokal
          </a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-[12px] font-medium ${
              isConnected && !checkingHealth
                ? "bg-[#d8ebd6] text-[#1f4a25]"
                : "bg-[#fde8c4] text-[#6a4300]"
            }`}
            title={statusTitle}
            aria-live="polite"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                checkingHealth
                  ? "bg-[#8a5a00] animate-pulse"
                  : isConnected
                    ? "bg-[#3f6742]"
                    : "bg-[#8a5a00]"
              }`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </div>

          <button
            type="button"
            onClick={onRefreshHealth}
            className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#c5c8be] bg-[#ffffff] px-3 py-2 text-[12px] font-medium text-[#444841] transition-colors duration-300 hover:bg-[#f2f4ed] hover:text-[#191c18]"
            aria-label="Periksa ulang koneksi layanan"
            title="Periksa ulang koneksi"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingHealth ? "animate-spin" : ""}`} aria-hidden="true" />
            <span className="hidden sm:inline">Periksa</span>
          </button>
        </div>
      </div>
    </header>
  );
}
