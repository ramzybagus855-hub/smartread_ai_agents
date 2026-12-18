"use client";

import { useCallback, useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { SmartReadPlayground } from "@/components/SmartReadPlayground";
import { Footer } from "@/components/Footer";
import { KeunggulanCards } from "@/components/KeunggulanCards";
import { checkBackendHealth, getApiBaseUrl, type BackendHealthStatus } from "@/lib/backend-client";

export default function HomePage() {
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const apiBaseUrl = getApiBaseUrl();

  const refreshHealth = useCallback(async () => {
    setCheckingHealth(true);
    const result = await checkBackendHealth(apiBaseUrl);
    setHealth(result);
    setCheckingHealth(false);
    return result;
  }, [apiBaseUrl]);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  return (
    <>
      <Navbar
        health={health}
        checkingHealth={checkingHealth}
        onRefreshHealth={() => refreshHealth()}
      />

      <div className="min-h-screen bg-[#f8faf3] text-[#191c18]">
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 overflow-x-hidden px-3.5 pt-6 pb-12 sm:gap-8 sm:px-6 sm:pt-8 sm:pb-16 lg:gap-10 lg:px-8">
          <section className="mx-auto max-w-4-py-2 text-center sm:py-4">
            <h1 className="mt-4 font-display text-[28px] leading-[1.2] font-semibold tracking-[-0.02em] text-[#55624d] text-balance sm:text-4xl lg:text-[46px] lg:leading-[1.15]">
              Baca dokumen panjang dengan{" "}
              <span className="italic text-[#6b7a62]">tenang dan terarah.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">
              Unggah PDF, ajukan pertanyaan, lalu dapatkan ringkasan terstruktur beserta sitasi yang mudah diperiksa.
            </p>
          </section>

          <SmartReadPlayground health={health} checkingHealth={checkingHealth} />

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

            <KeunggulanCards />
          </section>
        </main>

        <Footer apiBaseUrl={apiBaseUrl} />
      </div>
    </>
  );
}