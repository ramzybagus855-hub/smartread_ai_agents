"use client";

import React from "react";
import { ShieldCheck, Heart, Newspaper, Layers3 } from "lucide-react";

const FEATURES = [
  {
    icon: Layers3,
    title: "Satu Wadah Terpadu",
    desc: "Upload, tanya, pilih gaya, lihat narasi, dan cek sumber kutipan dalam satu panel yang sama.",
  },
  {
    icon: Heart,
    title: "Gaya /human",
    desc: "Narasi hangat dan mudah dipahami orang awam, dengan sitasi yang tetap ada tapi tidak mengganggu.",
  },
  {
    icon: Newspaper,
    title: "Gaya /natural",
    desc: "Narasi mengalir seperti editorial profesional: lugas, objektif, dan enak dibaca.",
  },
  {
    icon: ShieldCheck,
    title: "Sitasi Terpisah & Jelas",
    desc: "Jawaban utama dipisah dari daftar sumber sehingga klaim penting bisa dicek balik ke halaman dokumen.",
  },
];

export function FeaturesSection() {
  return (
    <section id="fitur" className="border-b border-white/10 py-14 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[#73D9C2] uppercase">Keunggulan</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-[#E5FFF5] sm:text-3xl">
            Dirancang untuk paham cepat, tetap bisa diverifikasi
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#DDF7F2]/78">
            SmartRead bukan hanya merangkum, tapi membantu Anda melihat dasar jawabannya.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="glass-soft rounded-2xl p-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#73D9C2]/15 text-[#73D9C2]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-[#E5FFF5]">{f.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#DDF7F2]/75">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
