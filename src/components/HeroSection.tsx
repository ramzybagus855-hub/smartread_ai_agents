"use client";

import React from "react";
import { ArrowDownRight, BookMarked, Quote, Sparkles, Wand2 } from "lucide-react";

export function HeroSection() {
  return (
    <section id="beranda" className="relative overflow-hidden border-b border-white/10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-20 left-[-5%] h-72 w-72 rounded-full bg-[#73D9C2]/20 blur-3xl" />
        <div className="absolute top-24 right-[5%] h-80 w-80 rounded-full bg-[#16A6B6]/20 blur-3xl" />
      </div>

      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 sm:py-18 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-20">
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-[#D9F8F2] backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-[#73D9C2]" />
            <span>SmartRead • Satu Wadah Citation & Synthesis</span>
          </div>

          <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-[#E5FFF5] text-balance sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]">
            Baca dokumen lebih cepat,{" "}
            <span className="bg-gradient-to-r from-[#73D9C2] to-[#E5FFF5] bg-clip-text text-transparent">
              dengan sitasi yang rapi
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#DDF7F2]/85 sm:text-lg">
            Unggah PDF, ajukan pertanyaan, lalu dapatkan narasi jawaban yang sudah disintesis
            bersama rujukan sumbernya. Pilih gaya penulisan <span className="font-medium text-[#E5FFF5]">/human</span> atau{" "}
            <span className="font-medium text-[#E5FFF5]">/natural</span> dalam satu alur yang sama.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#workspace"
              className="inline-flex items-center gap-2 rounded-full border border-[#73D9C2]/40 bg-gradient-to-r from-[#16A6B6] to-[#73D9C2] px-6 py-3 text-sm font-semibold text-[#04233F] shadow-xl shadow-[#071A3D]/20 transition hover:brightness-105"
            >
              <span>Buka Workspace</span>
              <ArrowDownRight className="h-4 w-4" />
            </a>
            <a
              href="#cara-kerja"
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-medium text-[#E5FFF5] backdrop-blur-md transition hover:bg-white/15"
            >
              <span>Lihat Cara Kerja</span>
            </a>
          </div>

          <div className="mt-8 flex flex-wrap gap-2.5 text-xs">
            {[
              { icon: Quote, label: "Sitasi [S1] / [Halaman X]" },
              { icon: Wand2, label: "Mode /human & /natural" },
              { icon: BookMarked, label: "Sumber kutipan terpisah" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/8 px-3 py-1.5 text-[#E5FFF5]/90 backdrop-blur-md"
                >
                  <Icon className="h-3.5 w-3.5 text-[#73D9C2]" />
                  <span className="font-medium">{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="glass-panel rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-4">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#BFECE5] uppercase">Preview Output</p>
                <h2 className="mt-1 text-lg font-semibold text-[#E5FFF5]">Narasi + Sitasi</h2>
              </div>
              <span className="rounded-full border border-[#73D9C2]/35 bg-[#16A6B6]/15 px-3 py-1 text-[11px] font-medium text-[#D9F8F2]">
                /human
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-2xl border border-white/15 bg-[#071A3D]/20 p-4">
                <p className="text-[11px] font-semibold tracking-wide text-[#73D9C2] uppercase">Inti Utama</p>
                <p className="mt-2 text-sm leading-relaxed text-[#E5FFF5]/92">
                  Dokumen ini menekankan pentingnya tata kelola yang transparan agar keputusan publik bisa
                  dipahami warga <span className="rounded-md bg-[#73D9C2]/20 px-1.5 py-0.5 text-[#BFF7EA]">[S1]</span>.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-[#071A3D]/20 p-4">
                <p className="text-[11px] font-semibold tracking-wide text-[#73D9C2] uppercase">Sumber Kutipan</p>
                <div className="mt-2 space-y-2">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-[#D9F8F2]">
                      <span className="rounded-full bg-[#16A6B6]/25 px-2 py-0.5 text-[#BFF7EA]">S1</span>
                      <span>Halaman 3</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#E5FFF5]/75">
                      “Transparansi proses kebijakan meningkatkan kepercayaan dan partisipasi masyarakat...”
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              {["#071A3D", "#174EA6", "#16A6B6", "#73D9C2", "#E5FFF5"].map((c) => (
                <span
                  key={c}
                  className="h-2.5 flex-1 rounded-full border border-white/20"
                  style={{ backgroundColor: c }}
                  aria-hidden="true"
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
