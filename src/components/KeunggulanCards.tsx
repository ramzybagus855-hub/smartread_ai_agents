"use client";

import { useState } from "react";
import { BookOpen, FileCheck2, History, ShieldCheck, type LucideIcon } from "lucide-react";

type Advantage = {
  title: string;
  desc: string;
  icon: LucideIcon;
};

const ADVANTAGES: Advantage[] = [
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
];

function canTilt() {
  if (typeof window === "undefined") return false;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return finePointer && !reduceMotion;
}

export function KeunggulanCards() {
  const [active, setActive] = useState<number | null>(null);

  const handleMove = (e: React.PointerEvent<HTMLElement>, index: number) => {
    if (!canTilt()) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 8;
    const rx = (0.5 - py) * 8;
    const clamp = (v: number) => Math.max(-4, Math.min(4, v));
    el.style.setProperty("--rx", `${clamp(rx).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${clamp(ry).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(px * 100).toFixed(2)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(2)}%`);
    setActive(index);
  };

  const handleLeave = (e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "50%");
    setActive(null);
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
      {ADVANTAGES.map((item, index) => {
        const Icon = item.icon;
        return (
          <article
            key={item.title}
            onPointerMove={(e) => handleMove(e, index)}
            onPointerLeave={handleLeave}
            className="group relative overflow-hidden rounded-xl border border-[#d8ddd2] bg-[#f2f4ed] p-4 transition-transform duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-14px_rgba(85,98,77,0.35)] motion-reduce:transition-none motion-reduce:hover:transform-none sm:p-5 lg:p-6"
            style={{
              transform: "perspective(800px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
              transformStyle: "preserve-3d",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out"
              style={{
                background:
                  "radial-gradient(240px circle at var(--mx, 50%) var(--my, 50%), rgba(85, 98, 77, 0.08), rgba(85, 98, 77, 0.03) 35%, transparent 72%)",
                opacity: active === index ? 1 : 0,
              }}
            />
            <div className="relative z-10">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#d9e7cd] text-[#55624d]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-display text-lg leading-snug font-semibold text-[#42503d] sm:text-xl">
                {item.title}
              </h3>
              <p className="mt-2 text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">
                {item.desc}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
