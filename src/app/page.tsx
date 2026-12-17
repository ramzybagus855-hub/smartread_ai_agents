"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, BookOpenCheck, Zap, History } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SmartReadPlayground } from "@/components/SmartReadPlayground";
import { Footer } from "@/components/Footer";
import { checkBackendHealth, getApiBaseUrl, type BackendHealthStatus } from "@/lib/backend-client";

const ADVANTAGES = [
  {
    icon: ShieldCheck,
    title: "Grounded & Anti-Halusinasi",
    desc: "Jawaban dikunci 100% pada isi dokumen yang diunggah, bukan asumsi di luar konteks.",
  },
  {
    icon: BookOpenCheck,
    title: "Pembacaan Multimodal Native",
    desc: "Membaca teks, tabel, dan PDF hasil scan secara langsung lewat Gemini File API.",
  },
  {
    icon: Zap,
    title: "Sitasi & Referensi Terstruktur",
    desc: "Output Markdown rapi dengan heading jelas dan rujukan bagian untuk tiap poin penting.",
  },
  {
    icon: History,
    title: "Riwayat & Ekspor Instan",
    desc: "Setiap hasil analisis tersimpan otomatis, bisa dibuka ulang, disalin, atau diunduh.",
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
    <div className="min-h-screen flex flex-col">
      <Navbar
        health={health}
        checkingHealth={checkingHealth}
        onRefreshHealth={() => void refreshHealth()}
        apiBaseUrl={apiBaseUrl}
      />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28, mass: 0.8 }}
            className="mb-7 sm:mb-8"
          >
            <p className="text-[11px] font-medium tracking-[0.18em] text-[#BFECE5]/85 uppercase tabular-meta">
              Workspace Dokumen
            </p>
            <h2 className="mt-3 max-w-[20ch] text-[1.9rem] font-semibold leading-[1.08] tracking-[-0.025em] text-[#E5FFF5] sm:text-[2.5rem]">
              Baca, bedah, dan sitasi PDF dalam satu tempat
            </h2>
            <p className="mt-3 max-w-[64ch] text-[15px] leading-[1.75] text-[#DDF7F2]/74 font-normal">
              Unggah PDF (termasuk hasil scan), jalankan analisis, lalu lihat hasil terstruktur dalam pop-up yang bisa dibuka-tutup per bagian.
            </p>
          </motion.div>

          <SmartReadPlayground health={health} apiBaseUrl={apiBaseUrl} />

          {/* Why SmartRead */}
          <section className="mt-12 sm:mt-14" id="keunggulan">
            <div className="mb-5">
              <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Keunggulan SmartRead</p>
              <h3 className="mt-2 text-xl font-semibold tracking-[-0.015em] text-[#E5FFF5] sm:text-2xl">Cepat, rapi, dan bisa dipercaya</h3>
              <p className="mt-2 max-w-[60ch] text-[14px] leading-[1.75] text-[#DDF7F2]/68">
                Dibangun untuk alur analisis dokumen yang stabil di Vercel dan nyaman dipakai.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {ADVANTAGES.map((c, idx) => {
                const Icon = c.icon;
                return (
                  <motion.div
                    key={c.title}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ type: "spring", stiffness: 320, damping: 28, mass: 0.8, delay: idx * 0.06 }}
                    whileHover={{ y: -6, scale: 1.01 }}
                    className="group glass-soft relative overflow-hidden rounded-2xl border border-white/12 p-5 transition-shadow duration-300 hover:shadow-[0_18px_60px_rgba(22,166,182,0.22)]"
                  >
                    <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#16A6B6]/10 blur-2xl transition-opacity duration-300 group-hover:opacity-100 opacity-60" />
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16A6B6]/18 text-[#73D9C2] shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] ring-1 ring-white/10 transition-transform duration-300 group-hover:scale-110 group-hover:bg-[#16A6B6]/24">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h4 className="mt-4 text-sm font-semibold text-[#E5FFF5]">{c.title}</h4>
                    <p className="mt-2 text-[13px] leading-[1.7] text-[#DDF7F2]/72">{c.desc}</p>
                  </motion.div>
                );
              })}
            </div>
          </section>
        </div>
      </main>
      <Footer apiBaseUrl={apiBaseUrl} />
    </div>
  );
}
