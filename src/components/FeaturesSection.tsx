"use client";

import React from "react";
import {
  BookOpen,
  History,
  Layers,
  ShieldCheck,
} from "lucide-react";

const PILLARS = [
  {
    title: "Struktur Jawaban 3 Bagian",
    description:
      "Setiap rangkuman otomatis dipetakan menjadi Inti Utama (2–3 kalimat), Poin Kunci (3–6 fakta/angka), dan Penjelasan Singkat Istilah yang ramah pembaca.",
    icon: Layers,
  },
  {
    title: "Guardrail Anti-Halusinasi Ketat",
    description:
      "Agent dilarang memakai pengetahuan luar atau menebak angka. Bila informasi tidak ada di Astra DB, sistem menyampaikan penolakan jujur standar.",
    icon: ShieldCheck,
  },
  {
    title: "Memori Kontekstual (100 Pesan)",
    description:
      "Mendukung pertanyaan lanjutan seperti \"minta analogi untuk istilah tadi\" dengan tetap memverifikasi fakta kembali ke konteks dokumen.",
    icon: History,
  },
  {
    title: "Glosarium Interaktif",
    description:
      "Istilah teknis dari dokumen otomatis diubah menjadi kartu glosarium dengan tombol cepat untuk meminta analogi sederhana satu klik.",
    icon: BookOpen,
  },
];

export function FeaturesSection() {
  return (
    <section
      id="fitur"
      className="border-b border-[#466B8B]/25 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-[#466B8B]/60 bg-[#1A3F75]/45 px-3 py-1 text-xs font-semibold text-[#8CB0CC]">
            Keunggulan Asisten Baca Pintar
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#EEF5FA] sm:text-3xl">
            Dirancang untuk Pemahaman Cepat &amp; Akurat
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#D4E2EE]/75">
            Seluruh aturan sistem prompt pada node{" "}
            <code className="font-mono text-[#8CB0CC]">Agent-Ldo4b</code>{" "}
            diterjemahkan langsung menjadi antarmuka web yang mudah dipindai.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-3xl border border-[#466B8B]/45 bg-gradient-to-b from-[#1A3F75]/45 to-[#0B1B3A]/90 p-5 transition hover:border-[#8CB0CC]/70"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#8CB0CC]/35 bg-[#00002A]/75 text-[#8CB0CC]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#EEF5FA]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#D4E2EE]/80">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
