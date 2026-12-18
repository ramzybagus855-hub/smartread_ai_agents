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

      <div className="min-h-screen overflow-x-hidden bg-[#f8faf3] text-[#191c18]">
        <main className="mx-auto flex max-w-7xl flex-col gap-10 px-3 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-10 lg:px-8 lg:gap-14">
          <section className="mx-auto max-w-4xl py-2 text-center sm:py-4">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#6a7463] uppercase">
              Workspace Dokumen
            </p>
            <h1 className="mt-4 font-display text-[42px] leading-[1.02] font-semibold tracking-[-0.02em] text-[#55624d] text-balance sm:text-[56px] lg:text-[64px]">
              Baca dokumen panjang dengan{" "}
              <span className="italic text-[#6b7a62]">tenang dan terarah.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-7 text-[#5f665a] sm:text-[16px]">
              Unggah PDF, ajukan pertanyaan, lalu dapatkan ringkasan terstruktur beserta sitasi yang mudah diperiksa.
            </p>
          </section>

          <SmartReadPlayground health={health} apiBaseUrl={apiBaseUrl} />

          <section id="keunggulan" className="grid grid-cols-1 gap-8 border-t border-[#d8ddd2] pt-10 lg:grid-cols-12 lg:gap-10 lg:pt-14">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-[#6a7463] uppercase">Keunggulan</p>
              <h2 className="mt-3 font-display text-[38px] leading-[1.08] font-semibold tracking-[-0.01em] text-[#55624d] sm:text-[44px]">
                Dirancang untuk ketelitian membaca.
              </h2>
              <p className="mt-4 max-w-md text-[15px] leading-7 text-[#5f665a]">
                Setiap langkah dibuat ringkas agar Anda bisa fokus pada isi dokumen, bukan pada kerumitan alat.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
              {ADVANTAGES.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.title}
                    className="rounded-2xl border border-[#d8ddd2] bg-[#f2f4ed] p-6 transition-colors duration-300 hover:bg-[#eef2e9]"
                  >
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#d9e7cd] text-[#55624d]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-display text-[28px] leading-tight font-semibold text-[#42503d]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-7 text-[#5f665a]">{item.desc}</p>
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
