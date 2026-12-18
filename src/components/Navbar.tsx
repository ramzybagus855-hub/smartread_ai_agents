"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import type { BackendHealthStatus } from "@/lib/backend-client";

interface NavbarProps {
  health: BackendHealthStatus | null;
  checkingHealth: boolean;
  onRefreshHealth: () => Promise<BackendHealthStatus>;
}

function NoticeIcon({ kind }: { kind: NoticeKind }) {
  if (kind === "checking") return <Loader2 className="h-3.5 w-3.5 animate-spin text-[#55624d]" aria-hidden="true" />;
  if (kind === "success") return <CheckCircle2 className="h-3.5 w-3.5 text-[#2f6f3e]" aria-hidden="true" />;
  return <AlertTriangle className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />;
}

const NAV_ITEMS = [
  { href: "#workspace", label: "Workspace" },
  { href: "#hasil", label: "Hasil Analisis" },
  { href: "#keunggulan", label: "Keunggulan" },
  { href: "#riwayat", label: "Riwayat Lokal" },
] as const;

export function Navbar({ health, checkingHealth, onRefreshHealth }: NavbarProps) {
  const isConnected = Boolean(health?.connected);
  const statusLabel = checkingHealth ? "Memeriksa..." : isConnected ? "Terhubung" : "Tidak terhubung";
  const tooltipText = checkingHealth
    ? "Sedang memeriksa koneksi ke layanan SmartRead..."
    : isConnected
      ? "Terhubung ke server SmartRead & layanan analisis AI. Siap memproses dokumen PDF Anda."
      : "Layanan sedang tidak merespons. Coba klik tombol Periksa.";

  const [notice, setNotice] = useState<Notice | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const showNotice = (kind: NoticeKind, text: string) => {
    setNotice({ kind, text });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  };

  const handleRefresh = async () => {
    showNotice("checking", "Memeriksa koneksi...");
    try {
      const result = await onRefreshHealth();
      if (result.connected) {
        showNotice("success", "Koneksi aktif dan siap digunakan.");
      } else {
        showNotice("error", "Gagal terhubung ke server.");
      }
    } catch {
      showNotice("error", "Gagal terhubung ke server.");
    }
  };

  const navItemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [navIndicator, setNavIndicator] = useState({ x: 0, w: 0, visible: false });

  const handleNavMove = (event: React.MouseEvent<HTMLElement>) => {
    if (reduceMotion) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    el.style.setProperty("--rx", `${((0.5 - py) * 4).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((px - 0.5) * 4).toFixed(2)}deg`);
  };

  const resetNavMotion = (event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>) => {
    const el = event.currentTarget;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  const activateNavItem = (index: number) => {
    const el = navItemRefs.current[index];
    if (!el) return;
    setNavIndicator({ x: el.offsetLeft, w: el.offsetWidth, visible: true });
  };

  return (
    <header
      className={`sticky top-0 z-30 ${
        isScrolled
          ? "border-b border-[#c5c8be]/60 bg-[#f8faf3]/96 shadow-[0_6px_16px_-12px_rgba(85,98,77,0.35)]"
          : "border-b border-[#c5c8be]/20 bg-[#f8faf3]/92"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3.5 py-2.5 sm:px-6 sm:py-3 lg:px-8">
        <a href="#workspace" className="inline-flex min-h-11 shrink-0 items-center rounded-md focus-ring">
          <Image
            src="/logo.png"
            alt="SmartRead - Asisten Baca Pintar"
            width={1770}
            height={528}
            priority
            className="h-11 w-auto shrink-0 object-contain sm:h-12 lg:h-14"
          />
        </a>

        <div className="hidden min-w-0 lg:block" style={{ perspective: "700px" }}>
          <nav
            aria-label="Navigasi utama"
            onMouseLeave={() => setNavIndicator((prev) => ({ ...prev, visible: false }))}
            className="relative flex items-center gap-2 overflow-x-auto no-scrollbar px-1 py-1 sm:gap-4 lg:gap-6"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-1/2 z-0 h-9 rounded-full border border-[#c5c8be]/50 bg-[#eef3e8]/80 shadow-[0_4px_10px_-8px_rgba(85,98,77,0.25)] transition-[transform,opacity] duration-200 ease-out"
              style={{
                width: navIndicator.w,
                opacity: navIndicator.visible ? 1 : 0,
                transform: `translateX(${navIndicator.x}px) translateY(-50%)`,
              }}
            />
            {NAV_ITEMS.map((item, index) => (
              <a
                key={item.href}
                ref={(el) => {
                  navItemRefs.current[index] = el;
                }}
                href={item.href}
                onMouseEnter={(e) => {
                  activateNavItem(index);
                  handleNavMove(e);
                }}
                onMouseMove={handleNavMove}
                onMouseLeave={(e) => {
                  resetNavMotion(e);
                }}
                onFocus={() => activateNavItem(index)}
                onBlur={(e) => resetNavMotion(e)}
                className="focus-ring group relative z-10 inline-flex min-h-11 shrink-0 items-center rounded-full border border-transparent px-4 py-2 text-[13.5px] font-medium leading-tight tracking-[0.02em] whitespace-nowrap text-[#3d4737] font-vintage transition-[transform,opacity] duration-200 ease-out hover:-translate-y-0.5 hover:border-[#55624d]/20 hover:bg-[#55624d]/[0.06] hover:text-[#253020] hover:shadow-[0_2px_0_rgba(85,98,77,0.22),0_8px_14px_-10px_rgba(85,98,77,0.35)] active:translate-y-[1px] active:shadow-[0_1px_0_rgba(85,98,77,0.18)] sm:text-sm md:text-[15px] lg:text-[15.5px]"
                style={{
                  transformStyle: "preserve-3d",
                  transform: reduceMotion
                    ? undefined
                    : "perspective(700px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
                }}
              >
                <span className="relative z-10">{item.label}</span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-2 bottom-0.5 h-[1.5px] origin-left scale-x-0 rounded-full bg-[#55624d] transition-transform duration-200 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100 group-active:scale-x-100"
                />
              </a>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="relative group">
            <div
              tabIndex={0}
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium whitespace-nowrap sm:text-[13px] ${isConnected && !checkingHealth ? "bg-[#d8ebd6] text-[#1f4a25]" : "bg-[#fde8c4] text-[#6a4300]"}`}
            >
              <span
                className={checkingHealth ? "h-2 w-2 rounded-full bg-[#8a5a00] animate-pulse" : isConnected ? "h-2 w-2 rounded-full bg-[#3f6742]" : "h-2 w-2 rounded-full bg-[#8a5a00]"}
                aria-hidden="true"
              />
              <span>{statusLabel}</span>
            </div>
            <div
              role="tooltip"
              className="absolute top-full right-0 mt-2.5 z-50 w-60 rounded-xl border border-[#c5c8be]/70 bg-[#f8faf3] px-3.5 py-2.5 text-left text-[11.5px] leading-relaxed font-normal text-[#3d4737] shadow-[0_8px_24px_rgba(85,98,77,0.12)] transition-all duration-150 ease-out opacity-0 translate-y-1 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0"
            >
              <span className="absolute -top-1.5 right-6 h-2.5 w-2.5 rotate-45 border-l border-t border-[#c5c8be]/70 bg-[#f8faf3]" aria-hidden="true" />
              {tooltipText}
            </div>
          </div>

          <div className="relative group">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border border-[#c5c8be] bg-[#ffffff] px-3 py-2 text-xs font-medium whitespace-nowrap text-[#444841] sm:text-[13px] cursor-pointer transition-[transform,opacity] duration-150 ease-out hover:bg-[#eef3e6] hover:border-[#55624d] hover:text-[#2f3b2a] active:scale-95"
              aria-label="Periksa ulang koneksi layanan"
            >
              <RefreshCw className={`h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-45 ${checkingHealth ? "animate-spin" : ""}`} aria-hidden="true" />
              <span className="hidden sm:inline">Periksa</span>
            </button>
            {!notice ? (
              <div
                style={{
                  backgroundColor: "#f8faf3",
                  borderColor: "rgba(197, 200, 190, 0.8)",
                  color: "#3d4737",
                  boxShadow: "0 8px 24px rgba(85, 98, 77, 0.14)",
                }}
                className="pointer-events-none absolute top-full right-0 mt-2.5 z-40 whitespace-nowrap rounded-xl border px-3 py-1.5 text-[11px] font-medium opacity-0 translate-y-1 transition-all duration-150 ease-out group-hover:opacity-100 group-hover:translate-y-0"
              >
                Cek ulang koneksi server
              </div>
            ) : null}
            {notice ? (
              <div
                aria-live="polite"
                className="absolute top-full right-0 mt-2.5 z-50 whitespace-nowrap flex items-center gap-2 rounded-xl border border-[#c5c8be]/70 bg-[#f8faf3] px-3.5 py-2 text-[11.5px] font-medium text-[#3d4737] shadow-[0_8px_24px_rgba(85,98,77,0.12)] pointer-events-none"
              >
                <span className="absolute -top-1.5 right-6 h-2.5 w-2.5 rotate-45 border-l border-t border-[#c5c8be]/70 bg-[#f8faf3]" aria-hidden="true" />
                <NoticeIcon kind={notice.kind} />
                <span>{notice.text}</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

type NoticeKind = "checking" | "success" | "error";

interface Notice {
  kind: NoticeKind;
  text: string;
}