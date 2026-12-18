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

type NoticeKind = "checking" | "success" | "error";

interface Notice {
  kind: NoticeKind;
  text: string;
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
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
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
  const [navIndicator, setNavIndicator] = useState({ left: 0, width: 0, visible: false });

  const handleNavMove = (event: React.MouseEvent<HTMLElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    el.style.setProperty("--rx", `${((0.5 - py) * 12).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((px - 0.5) * 12).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${(px * 100).toFixed(2)}%`);
    el.style.setProperty("--gy", `${(py * 100).toFixed(2)}%`);
  };

  const resetNavMotion = (event: React.MouseEvent<HTMLElement>) => {
    const el = event.currentTarget;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--gx", "50%");
    el.style.setProperty("--gy", "50%");
    setNavIndicator((prev) => ({ ...prev, visible: false }));
  };

  const activateNavItem = (index: number) => {
    const el = navItemRefs.current[index];
    if (!el) return;
    setNavIndicator({ left: el.offsetLeft, width: el.offsetWidth, visible: true });
  };

  return (
    <header className="sticky top-0 z-30 border-b border-[#c5c8be]/30 bg-[#f8faf3]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 py-2.5 sm:gap-4 sm:px-6 sm:py-3 lg:px-8">
        <a href="#workspace" className="inline-flex shrink-0 items-center rounded-md focus-ring">
          <Image
            src="/logo.png"
            alt="SmartRead - Asisten Baca Pintar"
            width={1770}
            height={528}
            priority
            className="h-12 w-auto shrink-0 object-contain sm:h-14"
          />
        </a>

        <div className="hidden shrink-0 lg:block" style={{ perspective: "900px", transformStyle: "preserve-3d" }}>
          <nav
            aria-label="Navigasi utama"
            onMouseMove={handleNavMove}
            onMouseLeave={resetNavMotion}
            className="relative flex shrink-0 items-center gap-1 xl:gap-2"
            style={{
              transformStyle: "preserve-3d",
              transform: "rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
              transition: "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 z-0 rounded-full border border-[#c5c8be]/60 bg-[#f8faf3] shadow-[0_10px_20px_-6px_rgba(85,98,77,0.18),0_2px_0_0_rgba(255,255,255,0.9)_inset] transition-[left,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                left: navIndicator.left,
                width: navIndicator.width,
                opacity: navIndicator.visible ? 1 : 0,
                transform: "translateY(-50%) translateZ(8px)",
                backgroundImage:
                  "radial-gradient(120px circle at var(--gx, 50%) var(--gy, 50%), rgba(255,255,255,0.95), rgba(248,250,243,0.7) 45%, transparent 85%)",
              }}
            />
            {NAV_ITEMS.map((item, index) => (
              <a
                key={item.href}
                ref={(el) => {
                  navItemRefs.current[index] = el;
                }}
                href={item.href}
                onMouseEnter={() => activateNavItem(index)}
                onFocus={() => activateNavItem(index)}
                className="focus-ring group relative z-10 rounded-full border border-transparent px-4 py-1.5 text-xs font-medium whitespace-nowrap text-[#3d4737] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-[1.03] hover:border-[#c5c8be]/60 hover:bg-[#f8faf3] hover:text-[#253020] hover:shadow-[0_10px_20px_-6px_rgba(85,98,77,0.18),0_2px_0_0_rgba(255,255,255,0.9)_inset] active:translate-y-0.5 active:scale-[0.98] active:shadow-inner sm:text-[13px]"
                style={{ transformStyle: "preserve-3d" }}
              >
                <span className="relative z-10">{item.label}</span>
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 left-1/2 h-[2px] w-[calc(100%-2rem)] -translate-x-1/2 origin-center scale-x-0 rounded-full bg-[#55624d] transition-transform duration-300 group-hover:scale-x-100 group-focus-visible:scale-x-100"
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
              className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium whitespace-nowrap sm:text-[13px] ${
                isConnected && !checkingHealth
                  ? "bg-[#d8ebd6] text-[#1f4a25]"
                  : "bg-[#fde8c4] text-[#6a4300]"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  checkingHealth
                    ? "bg-[#8a5a00] animate-pulse"
                    : isConnected
                      ? "bg-[#3f6742]"
                      : "bg-[#8a5a00]"
                }`}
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
              className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#c5c8be] bg-[#ffffff] px-3 py-2 text-xs font-medium whitespace-nowrap text-[#444841] sm:text-[13px] cursor-pointer transition-all duration-150 ease-out hover:bg-[#eef3e6] hover:border-[#55624d] hover:text-[#2f3b2a] active:scale-95"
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
