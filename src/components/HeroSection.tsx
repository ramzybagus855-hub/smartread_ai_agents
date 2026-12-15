"use client";

import React from "react";
import {
  ArrowDownRight,
  Compass,
  Database,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export function HeroSection() {
  return (
    <section
      id="beranda"
      className="relative overflow-hidden border-b border-[#466B8B]/25 pt-14 pb-18 sm:pt-20 sm:pb-24"
    >
      {/* Ambient radial glow inspired by the 5-swatch deep navy to ice palette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-gradient-to-b from-[#1A3F75]/45 via-[#466B8B]/20 to-transparent blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#466B8B]/60 bg-[#1A3F75]/40 px-3.5 py-1.5 text-xs font-medium text-[#8CB0CC]">
            <Sparkles className="h-3.5 w-3.5 text-[#8CB0CC]" />
            <span>Conversational Cartography Unlocked • SmartRead RAG</span>
          </div>

          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-[#EEF5FA] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.12]">
            Pahami Dokumen Panjang dengan{" "}
            <span className="bg-gradient-to-r from-[#8CB0CC] to-[#D4E2EE] bg-clip-text text-transparent">
              Asisten Baca Pintar
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#D4E2EE]/80 sm:text-lg">
            Sistem website AI Agent berbasis arsitektur{" "}
            <span className="font-semibold text-[#EEF5FA]">Langflow RAG</span>,{" "}
            <span className="font-semibold text-[#EEF5FA]">
              Google Gemini 3.8 Flash
            </span>
            , dan{" "}
            <span className="font-semibold text-[#EEF5FA]">
              Astra DB Vector Store
            </span>
            . Unggah dokumen Anda dan dapatkan ringkasan 3-bagian yang akurat,
            terstruktur, serta bebas halusinasi.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="#playground"
              className="inline-flex items-center gap-2.5 rounded-full bg-[#D4E2EE] px-6 py-3 text-sm font-bold text-[#00002A] shadow-lg shadow-[#00002A]/60 transition hover:bg-[#EEF5FA]"
            >
              <span>Buka Workspace SmartRead</span>
              <ArrowDownRight className="h-4 w-4" />
            </a>
            <a
              href="#cara-kerja"
              className="inline-flex items-center gap-2 rounded-full border border-[#466B8B] bg-[#1A3F75]/45 px-6 py-3 text-sm font-semibold text-[#D4E2EE] transition hover:border-[#8CB0CC] hover:bg-[#1A3F75]/75"
            >
              <span>Pelajari Alur RAG</span>
            </a>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#466B8B]/40 bg-[#0B1B3A]/75 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#8CB0CC]">
                <Layers className="h-4 w-4" />
                <span>Output 3 Bagian</span>
              </div>
              <p className="mt-1 text-xs text-[#D4E2EE]/75">
                Inti Utama, Poin Kunci, &amp; Glosarium Istilah
              </p>
            </div>
            <div className="rounded-2xl border border-[#466B8B]/40 bg-[#0B1B3A]/75 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#8CB0CC]">
                <Database className="h-4 w-4" />
                <span>Astra DB RAG</span>
              </div>
              <p className="mt-1 text-xs text-[#D4E2EE]/75">
                Chunk 1000/200 &amp; Top-4 Semantic Search
              </p>
            </div>
            <div className="col-span-2 rounded-2xl border border-[#466B8B]/40 bg-[#0B1B3A]/75 p-3.5 sm:col-span-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#8CB0CC]">
                <ShieldCheck className="h-4 w-4" />
                <span>Anti-Halusinasi</span>
              </div>
              <p className="mt-1 text-xs text-[#D4E2EE]/75">
                Hanya fakta eksplisit dari dokumen
              </p>
            </div>
          </div>
        </div>

        {/* Right visual preview mimicking the layered 5-pill palette aesthetic */}
        <div className="lg:col-span-5">
          <div className="relative rounded-3xl border border-[#466B8B]/50 bg-gradient-to-b from-[#1A3F75]/65 to-[#0B1B3A]/95 p-5 shadow-2xl shadow-[#00002A]/80">
            <div className="mb-4 flex items-center justify-between border-b border-[#466B8B]/30 pb-3">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#8CB0CC]" />
                <span className="text-xs font-semibold tracking-wide text-[#D4E2EE] uppercase">
                  Pratinjau Format Jawaban
                </span>
              </div>
              <span className="rounded-full bg-[#466B8B]/40 px-2.5 py-0.5 font-mono text-[10px] text-[#D4E2EE]">
                gemini-3.8-flash
              </span>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl border border-[#8CB0CC]/35 bg-[#1A3F75]/70 p-3.5">
                <div className="text-[11px] font-bold tracking-wider text-[#8CB0CC] uppercase">
                  1. Inti Utama
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#EEF5FA]/90">
                  Ringkasan padat 2–3 kalimat aktif yang menangkap gagasan pokok
                  bagian dokumen yang ditanyakan.
                </p>
              </div>

              <div className="rounded-2xl border border-[#466B8B]/50 bg-[#0B1B3A]/85 p-3.5">
                <div className="text-[11px] font-bold tracking-wider text-[#8CB0CC] uppercase">
                  2. Poin Kunci
                </div>
                <ul className="mt-1.5 space-y-1 text-xs text-[#D4E2EE]/85">
                  <li className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8CB0CC]" />
                    <span>3–6 fakta spesifik, mekanisme, &amp; angka akurat</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8CB0CC]" />
                    <span>Terverifikasi langsung lewat pencarian Astra DB</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl border border-[#8CB0CC]/40 bg-[#D4E2EE] p-3.5 text-[#00002A]">
                <div className="text-[11px] font-bold tracking-wider text-[#1A3F75] uppercase">
                  3. Penjelasan Singkat Istilah
                </div>
                <p className="mt-1 text-xs leading-relaxed">
                  <span className="font-bold">Vector Store</span>: Penyimpanan
                  teks dalam bentuk angka makna agar AI cepat menemukan bagian
                  dokumen yang paling relevan.
                </p>
              </div>
            </div>

            {/* Subtle 5-swatch palette strip */}
            <div className="mt-4 flex items-center justify-between pt-1">
              <span className="text-[10px] font-medium text-[#8CB0CC]">
                SmartRead Palette System
              </span>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-6 rounded-full bg-[#00002A] ring-1 ring-[#466B8B]/60" />
                <span className="h-2.5 w-6 rounded-full bg-[#1A3F75]" />
                <span className="h-2.5 w-6 rounded-full bg-[#466B8B]" />
                <span className="h-2.5 w-6 rounded-full bg-[#8CB0CC]" />
                <span className="h-2.5 w-6 rounded-full bg-[#D4E2EE]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
