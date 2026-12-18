"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, FileCheck2, History, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SmartReadPlayground } from "@/components/SmartReadPlayground";
import { Footer } from "@/components/Footer";
import { checkBackendHealth, getApiBaseUrl, type BackendHealthStatus } from "@/lib/backend-client";

const ADVANTAGES = [
  {
    icon: ShieldCheck,
    title: "Sitasi Terverifikasi",
    desc: "Jawaban disusun dari isi dokumen yang Anda unggah, dengan rujukan yang bisa ditelusuri.",
  },
  {
    icon: FileCheck2,
    title: "Alur PDF Fleksibel",
    desc: "File kecil diproses langsung, sementara PDF besar ditangani lewat alur unggah bertahap yang stabil.",
  },
  {
    icon: BookOpen,
    title: "Hasil Mudah Dibaca",
    desc: "Ringkasan, poin penting, analisis, sitasi, dan glosarium ditampilkan dalam struktur yang rapi.",
  },
  {
    icon: History,
    title: "Riwayat Tersimpan Lokal",
    desc: "Hasil analisis tersimpan di browser Anda sehingga bisa dibuka kembali, disalin, atau diunduh.",
  },
] as const;

export default function HomePage() {
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const apiBaseUrl = getApiBaseUrl();

  const refreshHealth = useCallback(async () => {
    setCheckingHealth(true);
    const result = await checkBackendHealth(apiBaseUrl);
    setHealth(result);
    setCheckingHealth(false);
  }, [apiBaseUrl]);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  return (
    <>
      <Navbar
        health={health}
        checkingHealth={checkingHealth}
        onRefreshHealth={() => void refreshHealth()}
        apiBaseUrl={apiBaseUrl}
      />

      <div className="min-h-screen bg-[#f8faf3] text-[#191c18]">
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 overflow-x-hidden px-3.5 pt-6 pb-12 sm:gap-8 sm:px-6 sm:pt-8 sm:pb-16 lg:gap-10 lg:px-8">
          <section className="mx-auto max-w-4xl py-2 text-center sm:py-4">
            <p className="text-[11px] font-semibold tracking-wide text-[#6a7463] uppercase sm:text-xs">
              Workspace Dokumen
            </p>
            <h1 className="mt-4 font-display text-[28px] leading-[1.2] font-semibold tracking-[-0.02em] text-[#55624d] text-balance sm:text-4xl lg:text-[46px] lg:leading-[1.15]">
              Baca dokumen panjang dengan{" "}
              <span className="italic text-[#6b7a62]">tenang dan terarah.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">
              Unggah PDF, ajukan pertanyaan, lalu dapatkan ringkasan terstruktur beserta sitasi yang mudah diperiksa.
            </p>
          </section>

          <SmartReadPlayground health={health} apiBaseUrl={apiBaseUrl} />

          <section id="keunggulan" className="scroll-mt-24 grid grid-cols-1 gap-6 border-t border-[#d8ddd2] pt-8 sm:gap-8 lg:grid-cols-12 lg:gap-10 lg:pt-12">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-semibold tracking-wide text-[#6a7463] uppercase sm:text-xs">Keunggulan</p>
              <h2 className="mt-3 font-display text-xl leading-snug font-semibold text-[#55624d] sm:text-2xl lg:text-[26px]">
                Dirancang untuk ketelitian membaca.
              </h2>
              <p className="mt-4 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">
                Setiap langkah dibuat ringkas agar Anda bisa fokus pada isi dokumen, bukan pada kerumitan alat.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
              {ADVANTAGES.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.title}
                    className="rounded-xl border border-[#d8ddd2] bg-[#f2f4ed] p-4 transition-colors duration-300 hover:bg-[#eef2e9] sm:p-5 lg:p-6"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#d9e7cd] text-[#55624d]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-display text-lg leading-snug font-semibold text-[#42503d] sm:text-xl">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">{item.desc}</p>
                  </article>
                );
              })}
            </div>
          </section>
        </main>

        <Footer apiBaseUrl={apiBaseUrl} />
      </div>
    </>
  );
}
