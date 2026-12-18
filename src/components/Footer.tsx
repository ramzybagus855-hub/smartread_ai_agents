"use client";

import React from "react";

export function Footer({ apiBaseUrl }: { apiBaseUrl: string }) {
  void apiBaseUrl;
  return (
    <footer className="border-t border-[#d8ddd2] bg-[#f2f4ed]">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3.5 py-6 text-xs text-[#5f665a] sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:text-[13px] lg:px-8">
        <div className="flex flex-col gap-1">
          <p className="font-display text-xl leading-snug font-semibold text-[#55624d] sm:text-2xl">SmartRead</p>
          <p>Asisten baca dokumen untuk ringkasan dan sitasi yang lebih mudah ditelusuri.</p>
        </div>
        <p className="text-[11px] tracking-wide text-[#5f665a] sm:text-xs">Riwayat analisis disimpan secara lokal di browser Anda.</p>
      </div>
    </footer>
  );
}
