"use client";

import React from "react";

export function Footer({ apiBaseUrl }: { apiBaseUrl: string }) {
  void apiBaseUrl;
  return (
    <footer className="border-t border-[#d8ddd2] bg-[#f2f4ed]">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-[13px] text-[#5f665a] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-col gap-1">
          <p className="font-display text-[22px] leading-none font-semibold text-[#55624d]">SmartRead</p>
          <p>Asisten baca dokumen untuk ringkasan dan sitasi yang lebih mudah ditelusuri.</p>
        </div>
        <p className="text-[12px] tracking-[0.01em] text-[#5f665a]">Riwayat analisis disimpan secara lokal di browser Anda.</p>
      </div>
    </footer>
  );
}
