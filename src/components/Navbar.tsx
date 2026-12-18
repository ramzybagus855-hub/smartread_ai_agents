"use client";

import React from "react";
import Image from "next/image";
import { RefreshCw } from "lucide-react";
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
    <header className="sticky top-0 z-30 border-b border-[#c5c8be]/30 bg-[#f8faf3]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-2.5 sm:gap-4 sm:px-6 sm:py-3 lg:px-8">
        <a href="#workspace" className="inline-flex shrink-0 items-center rounded-md focus-ring">
          <Image
            src="/logo.png"
            alt="SmartRead - Asisten Baca Pintar"
            width={1770}
            height={528}
            priority
            className="h-12 w-auto shrink-0 object-contain sm:h-14"
          />
        </a>

        <nav aria-label="Navigasi utama" className="hidden shrink-0 items-center gap-5 lg:flex xl:gap-7">
          <a href="#workspace" className="focus-ring rounded-sm text-xs font-medium whitespace-nowrap text-[#55624d] transition-colors duration-300 hover:text-[#191c18] sm:text-[13px]">
            Workspace
          </a>
          <a href="#hasil" className="focus-ring rounded-sm text-xs font-medium whitespace-nowrap text-[#5f665a] transition-colors duration-300 hover:text-[#55624d] sm:text-[13px]">
            Hasil Analisis
          </a>
          <a href="#keunggulan" className="focus-ring rounded-sm text-xs font-medium whitespace-nowrap text-[#5f665a] transition-colors duration-300 hover:text-[#55624d] sm:text-[13px]">
            Keunggulan
          </a>
          <a href="#riwayat" className="focus-ring rounded-sm text-xs font-medium whitespace-nowrap text-[#5f665a] transition-colors duration-300 hover:text-[#55624d] sm:text-[13px]">
            Riwayat Lokal
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div
            className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium whitespace-nowrap sm:text-[13px] ${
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
            className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#c5c8be] bg-[#ffffff] px-3 py-2 text-xs font-medium whitespace-nowrap text-[#444841] transition-colors duration-300 hover:bg-[#f2f4ed] hover:text-[#191c18] sm:text-[13px]"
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
