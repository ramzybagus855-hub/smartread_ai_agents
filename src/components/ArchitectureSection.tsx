"use client";

import React from "react";
import { FileSearch, Scissors, BrainCircuit, MessageSquareQuote } from "lucide-react";

const STEPS = [
  {
    icon: FileSearch,
    title: "1. Ekstrak Dokumen",
    desc: "PDF dibaca per halaman, lalu dibersihkan agar teks siap diproses.",
    tag: "pypdf",
  },
  {
    icon: Scissors,
    title: "2. Petakan Sitasi",
    desc: "Teks dipotong menjadi potongan konteks dengan ID sumber dan nomor halaman.",
    tag: "sources[]",
  },
  {
    icon: BrainCircuit,
    title: "3. Sintesis Jawaban",
    desc: "Gemini menyusun narasi berdasarkan konteks relevan dengan patokan gaya /human atau /natural.",
    tag: "gemini",
  },
  {
    icon: MessageSquareQuote,
    title: "4. Tampilkan Terpisah",
    desc: "Narasi bersitasi ditampilkan bersama daftar sumber kutipan asli secara rapi.",
    tag: "citations",
  },
];

export function ArchitectureSection() {
  return (
    <section id="cara-kerja" className="border-b border-white/10 py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[#73D9C2] uppercase">Cara Kerja</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#E5FFF5] sm:text-3xl">
            Satu alur, dari dokumen ke jawaban bersitasi
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#DDF7F2]/78">
            Backend FastAPI memisahkan proses <span className="text-[#E5FFF5] font-medium">pengambilan konteks/sitasi</span> dan{" "}
            <span className="text-[#E5FFF5] font-medium">penulisan narasi</span>, lalu frontend menampilkannya dalam satu workspace.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.title} className="glass-soft rounded-2xl p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A6B6]/20 text-[#73D9C2]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-[#DDF7F2]/70">
                    {s.tag}
                  </span>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-[#E5FFF5]">{s.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#DDF7F2]/75">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
