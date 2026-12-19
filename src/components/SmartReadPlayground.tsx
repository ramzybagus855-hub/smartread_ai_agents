"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ArrowUp, Clock3, FileText, FileUp, History, Loader2, Trash2, X } from "lucide-react";
import {
  analyzeDocument,
  uploadLargeFileResumable,
  uploadSmallFileInline,
  type BackendHealthStatus,
  type CitationStyle,
} from "@/lib/backend-client";
import { ResultModal } from "./ResultModal";
import { AnalysisResultView } from "./AnalysisResultView";
import {
  addHistoryItem,
  clearHistory,
  loadHistory,
  removeHistoryItem,
  type HistoryItem,
} from "@/lib/history";

interface Props {
  health: BackendHealthStatus | null;
  checkingHealth: boolean;
}

const STYLE_OPTIONS: Array<{ value: CitationStyle; label: string; prefix: string; hint: string }> = [
  { value: "default", label: "default", prefix: "", hint: "Standar terstruktur" },
  { value: "human", label: "/human", prefix: "/human ", hint: "Ringkas dan komunikatif" },
  { value: "natural", label: "/natural", prefix: "/natural ", hint: "Mengalir dan natural" },
];

const MAX_INLINE_BYTES = 3 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PROMPT_CHARS = 4000;
const ANALYSIS_TIMEOUT_MS = 150_000;
const DEFAULT_PROMPT = "Analisis dokumen ini secara menyeluruh. Buat ringkasan eksekutif, poin-poin utama, analisis detail penting, serta sitasi/referensi bagian yang relevan.";

type ActiveResult = {
  fileName: string;
  timestamp: number | null;
  text: string;
  modelUsed?: string;
  citationStyle: CitationStyle;
  prompt?: string;
  fileSize?: number;
  key: string;
};

function detectPrefixStyle(text: string): CitationStyle | null {
  const t = text.trimStart().toLowerCase();
  if (t.startsWith("/human")) return "human";
  if (t.startsWith("/natural")) return "natural";
  return null;
}

function sanitizeDisplayName(name: string): string {
  return name.replace(/[^\w.\- ()\[\]]+/g, "_").slice(0, 120) || "document.pdf";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(ts: number) {
  try {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString("id-ID");
  }
}

export function SmartReadPlayground({ health, checkingHealth }: Props) {
  const [localHealth, setLocalHealth] = useState<BackendHealthStatus | null>(health);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const [citationStyle, setCitationStyle] = useState<CitationStyle>("default");
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);

  const [stage, setStage] = useState<string>("");
  const [stageIndex, setStageIndex] = useState<0 | 1 | 2 | 3>(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [notice, setNotice] = useState("");

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [activeResult, setActiveResult] = useState<ActiveResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const resultSectionRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRef = useRef(false);

  useEffect(() => { setLocalHealth(health); }, [health]);
  useEffect(() => { setHistory(loadHistory()); }, []);
  useEffect(() => {
    return () => { abortRef.current?.abort(); };
  }, []);

  useEffect(() => {
    if (!pendingScrollRef.current || !activeResult) return;
    pendingScrollRef.current = false;
    requestAnimationFrame(() => {
      resultSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [activeResult]);

  const activeStyle = useMemo(() => detectPrefixStyle(prompt) ?? citationStyle, [prompt, citationStyle]);
  const activeStyleMeta = STYLE_OPTIONS.find((o) => o.value === activeStyle) ?? STYLE_OPTIONS[0];
  const canAnalyze = Boolean(selectedFile) && !analyzing && prompt.trim().length > 0 && prompt.trim().length <= MAX_PROMPT_CHARS;

  const onPickFile = (file: File | null) => {
    if (analyzing) return;
    setErrorMsg("");
    setNotice("");
    if (!file) { setSelectedFile(null); return; }
    const isPdfMime = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdfMime) {
      setSelectedFile(null);
      setErrorMsg("Hanya file PDF yang diizinkan.");
      return;
    }
    if (file.size <= 0) {
      setSelectedFile(null);
      setErrorMsg("File PDF kosong atau rusak. Silakan pilih file lain.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setErrorMsg(`Ukuran file ${formatBytes(file.size)} melebihi batas 20 MB. Perkecil atau pisah dokumen lalu coba lagi.`);
      return;
    }
    setSelectedFile(file);
    setNotice(file.size > MAX_INLINE_BYTES
      ? "File lebih dari 3 MB akan diunggah bertahap agar proses tetap stabil."
      : "File siap dianalisis.");
  };

  const onDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation(); setIsDragOver(false);
    onPickFile(e.dataTransfer.files?.[0] || null);
  };
  const onDragOverZone = (e: React.DragEvent<HTMLDivElement>) => { e.preventDefault(); e.stopPropagation(); if (!isDragOver) setIsDragOver(true); };
  const onDragLeaveZone = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation();
    const next = e.relatedTarget as Node | null;
    if (next && e.currentTarget.contains(next)) return;
    setIsDragOver(false);
  };

  const applyStyle = (style: CitationStyle) => {
    setCitationStyle(style);
    const cleaned = prompt.replace(/^\/(human|natural)\s*/i, "");
    const opt = STYLE_OPTIONS.find((o) => o.value === style);
    setPrompt((opt?.prefix || "") + cleaned);
  };

  const showResult = (data: Omit<ActiveResult, "key"> & { key?: string }, opts?: { scroll?: boolean; openModal?: boolean }) => {
    const key = data.key || `${data.timestamp ?? Date.now()}-${data.fileName}-${(data.text || "").slice(0, 24)}`;
    setActiveResult({ ...data, key });
    if (opts?.openModal) setModalOpen(true);
    if (opts?.scroll) pendingScrollRef.current = true;
  };

  const handleAnalyze = async () => {
    if (!selectedFile || analyzing || inFlightRef.current) return;
    const trimmedPrompt = prompt.trim() || DEFAULT_PROMPT;
    if (trimmedPrompt.length > MAX_PROMPT_CHARS) {
      setErrorMsg(`Instruksi terlalu panjang (maks ${MAX_PROMPT_CHARS} karakter).`);
      return;
    }

    const styleForSend = detectPrefixStyle(trimmedPrompt) ?? citationStyle;
    inFlightRef.current = true;
    setAnalyzing(true);
    setErrorMsg("");
    setNotice("");
    setStageIndex(1);
    setStage("1/3 Menyiapkan dokumen...");

    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ANALYSIS_TIMEOUT_MS);

    try {
      let fileUri: string | undefined;
      let fileBase64: string | undefined;
      const mimeType = selectedFile.type || "application/pdf";
      const fileName = sanitizeDisplayName(selectedFile.name);

      if (selectedFile.size <= MAX_INLINE_BYTES) {
        const inline = await uploadSmallFileInline({ file: selectedFile });
        fileBase64 = inline.fileBase64;
      } else {
        setStage("1/3 Mengunggah dokumen secara bertahap...");
        const uploaded = await uploadLargeFileResumable({
          file: selectedFile,
          signal: controller.signal,
          onProgress: (pct) => setStage(`1/3 Mengunggah dokumen secara bertahap... ${pct}%`),
        });
        fileUri = uploaded.fileUri;
      }

      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");

      setStageIndex(2);
      setStage("2/3 Membaca dan menganalisis isi dokumen...");

      const result = await analyzeDocument({
        message: trimmedPrompt,
        fileUri,
        fileBase64,
        mimeType,
        filename: fileName,
        citationStyle: styleForSend,
        signal: controller.signal,
      });

      setStageIndex(3);
      setStage("3/3 Merapikan hasil dan sitasi...");

      const finalText = (result.text || "").trim();
      if (!finalText) throw new Error("Hasil analisis kosong. Silakan coba lagi.");

      const ts = Date.now();
      const next = addHistoryItem({
        fileName,
        prompt: trimmedPrompt,
        result: finalText,
        modelUsed: result.modelUsed,
        citationStyle: styleForSend,
        timestamp: ts,
      });
      setHistory(next);
      showResult(
        {
          key: `${ts}-${fileName}`,
          fileName,
          timestamp: ts,
          text: finalText,
          modelUsed: result.modelUsed,
          citationStyle: styleForSend,
          prompt: trimmedPrompt,
          fileSize: selectedFile.size,
        },
        { scroll: true, openModal: false }
      );
      setNotice("Analisis selesai. Hasil ditampilkan di panel kanan.");
    } catch (err) {
      const isAbort = (err instanceof DOMException && err.name === "AbortError") || controller.signal.aborted;
      if (isAbort) {
        if (timedOut) {
          setErrorMsg("Analisis memakan waktu terlalu lama (timeout). Periksa koneksi lalu coba lagi.");
        } else {
          setNotice("Analisis dibatalkan.");
        }
      } else {
        setErrorMsg(err instanceof Error && err.message ? err.message : "Gagal menganalisis dokumen. Silakan coba lagi.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) abortRef.current = null;
      inFlightRef.current = false;
      setAnalyzing(false);
      setStage("");
      setStageIndex(0);
    }
  };

  const handleCancel = () => {
    if (!analyzing) return;
    abortRef.current?.abort();
  };

  const onPromptKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void handleAnalyze();
    }
  };

  const connectionLabel = localHealth?.connected ? "Terhubung" : "Tidak terhubung";

  return (
    <motion.section
      id="workspace"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      aria-label="SmartRead Playground"
      className="scroll-mt-24 rounded-2xl bg-[#f2f4ed] p-3.5 sm:p-6 lg:p-7"
    >
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12 lg:gap-7 items-start">
        <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-5">
          <div className="rounded-xl border border-[#d8ddd2] bg-[#ffffff] p-4 sm:p-5 lg:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl leading-snug font-semibold text-[#42503d] sm:text-2xl lg:text-[26px]">Dokumen PDF</h2>
                <p className="mt-2 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">Unggah satu file PDF untuk dianalisis.</p>
              </div>
              <span className="shrink-0 rounded-full bg-[#f2f4ed] px-3 py-1.5 text-xs font-medium text-[#5f665a] tabular-meta sm:text-[13px]">Maks. {MAX_FILE_BYTES / (1024 * 1024)} MB</span>
            </div>

            <div
              onDrop={onDropFile}
              onDragOver={onDragOverZone}
              onDragEnter={onDragOverZone}
              onDragLeave={onDragLeaveZone}
              className={`mt-5 rounded-2xl border border-dashed p-4 transition-colors duration-300 ${isDragOver ? "border-[#7a8a72] bg-[#eef3e8]" : "border-[#cfd7c8] bg-[#fbfcf9]"}`}
            >
              <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" className="hidden" disabled={analyzing} onChange={(e) => onPickFile(e.target.files?.[0] || null)} />
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {selectedFile ? (
                    <div id="uploaded-file-wrapper" className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                      <span className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full bg-[#d9e7cd] px-3 py-2 text-xs font-medium text-[#2f3f2a] sm:text-[13px]">
                        <FileText className="h-4 w-4 shrink-0 text-[#55624d]" aria-hidden="true" />
                        <span id="active-file-name" className="min-w-0 max-w-full truncate" title={sanitizeDisplayName(selectedFile.name)}>{sanitizeDisplayName(selectedFile.name)}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center rounded-full bg-[#f2f4ed] px-3 py-2 text-xs font-medium text-[#5f665a] tabular-meta sm:text-[13px]">{formatBytes(selectedFile.size)}</span>
                    </div>
                  ) : (
                    <div>
                      <p className="text-sm font-medium text-[#42503d] sm:text-[15px]">Tarik file PDF ke sini</p>
                      <p className="mt-1 text-[11px] leading-[1.6] text-[#5f665a] sm:text-xs">{isDragOver ? "Lepaskan file untuk memilihnya." : "Atau pilih file dari perangkat Anda."}</p>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedFile ? (
                    <button type="button" onClick={() => onPickFile(null)} disabled={analyzing} className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#d4dacd] bg-white text-[#6a7463] transition-colors duration-300 hover:bg-[#f2f4ed] disabled:cursor-not-allowed disabled:opacity-50" aria-label="Hapus file terpilih" title="Hapus file">
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button type="button" onClick={() => fileInputRef.current?.click()} disabled={analyzing} className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#c5c8be] bg-white px-4 py-2.5 text-xs font-medium text-[#42503d] transition-colors duration-300 hover:bg-[#f2f4ed] disabled:cursor-not-allowed disabled:opacity-50 sm:text-[13px]">
                    <FileUp className="h-4 w-4 text-[#55624d]" aria-hidden="true" />
                    <span>{selectedFile ? "Ganti file" : "Pilih file PDF"}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <AnimatePresence mode="wait">
                {errorMsg ? (
                  <motion.div key="err" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="flex min-w-0 items-start gap-2.5 rounded-xl border border-[#efcfcc] bg-[#fbeae8] px-3.5 py-3 text-[11px] leading-[1.6] text-[#7f2f2c] sm:text-xs">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{errorMsg}</span>
                  </motion.div>
                ) : notice ? (
                  <motion.div key="notice" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="min-w-0 break-words rounded-xl border border-[#d7e5d3] bg-[#eef5eb] px-3.5 py-3 text-[11px] leading-[1.6] text-[#35533a] sm:text-xs">
                    {notice}
                  </motion.div>
                ) : null}
              </AnimatePresence>
              <p className="text-[11px] leading-5 text-[#6a7463] tabular-meta sm:text-xs">File di atas 3 MB diproses bertahap agar unggahan tetap stabil.</p>
            </div>
          </div>

          <div className="rounded-xl border border-[#d8ddd2] bg-[#ffffff] p-4 sm:p-5 lg:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-[#6a7463] uppercase sm:text-xs">Langkah 2</p>
                <h2 className="mt-2 font-display text-xl leading-snug font-semibold text-[#42503d] sm:text-2xl lg:text-[26px]">Instruksi &amp; Gaya</h2>
                <p className="mt-2 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">Tulis fokus analisis, lalu pilih gaya bahasa hasil.</p>
              </div>
              <div className="hidden sm:block text-right">
                <p className="text-[11px] text-[#6a7463] sm:text-xs">Status layanan</p>
                <p className={`mt-1 text-xs font-medium sm:text-[13px] ${localHealth?.connected ? "text-[#3f6742]" : "text-[#8a5a00]"}`}>{checkingHealth ? "Memeriksa..." : connectionLabel}</p>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#42503d] sm:text-[13px]">Gaya sitasi &amp; bahasa</span>
                <span className="text-[11px] text-[#6a7463] sm:text-xs">{activeStyleMeta.hint}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Pilih gaya sitasi">
                {STYLE_OPTIONS.map((opt) => {
                  const active = activeStyle === opt.value;
                  return (
                    <button key={opt.value} type="button" onClick={() => applyStyle(opt.value)} disabled={analyzing} className={`focus-ring rounded-full px-4 py-2 text-xs font-medium transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-50 sm:text-[13px] ${active ? "bg-[#55624d] text-white" : "bg-[#f2f4ed] text-[#5f665a] hover:bg-[#e8eee2] hover:text-[#42503d]"}`} aria-pressed={active}>
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="prompt-input" className="text-xs font-medium text-[#42503d] sm:text-[13px]">Instruksi analisis</label>
                <span className={`text-[11px] tabular-meta sm:text-xs ${prompt.length > MAX_PROMPT_CHARS ? "text-[#9e3f3b]" : "text-[#6a7463]"}`}>{prompt.length}/{MAX_PROMPT_CHARS}</span>
              </div>
              <textarea id="prompt-input" value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_CHARS + 200))} onKeyDown={onPromptKeyDown} rows={5} maxLength={MAX_PROMPT_CHARS + 200} placeholder="Contoh: Rangkum poin penting dokumen ini dan sebutkan sitasi halamannya..." className="mt-2 min-h-[100px] w-full rounded-xl border border-[#d4dacd] bg-[#f8faf3] p-3 text-sm leading-relaxed text-[#191c18] placeholder:text-[#7a8275] outline-none transition-colors duration-300 focus:border-[#98a68e] focus:bg-white sm:min-h-[120px] sm:p-4 sm:text-[15px]" disabled={analyzing} />
              <p className="mt-2 text-[11px] text-[#6a7463] sm:text-xs">Tekan <span className="tabular-meta">Ctrl + Enter</span> untuk mulai analisis.</p>
            </div>

            <div className="mt-5 rounded-xl bg-[#f2f4ed] p-2.5 sm:p-3.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <p className="text-xs font-medium text-[#42503d] sm:text-[13px]">Progres analisis</p>
                <p className="text-[11px] text-[#6a7463] tabular-meta sm:text-xs">{analyzing ? `Tahap ${stageIndex}/3` : "Siap saat Anda mulai"}</p>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#dce3d6]">
                <div className="h-full rounded-full bg-[#7f9574] transition-all duration-500" style={{ width: `${analyzing ? Math.max(12, stageIndex * 33.4) : 0}%` }} />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-[#5f665a] sm:gap-3 sm:text-sm">
                {["Siapkan", "Analisis", "Rapikan"].map((label, idx) => {
                  const n = (idx + 1) as 1 | 2 | 3;
                  const done = stageIndex >= n;
                  return (
                    <div key={label} className={`min-w-0 rounded-lg p-2.5 text-center sm:p-3.5 sm:text-left ${done ? "bg-[#dfe9d8] text-[#42503d]" : "bg-[#ecefe8]"}`}>
                      <span className="tabular-meta">{n}.</span> <span className="break-words">{label}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 min-h-[20px] text-[11px] leading-[1.6] text-[#5f665a] sm:text-xs" aria-live="polite">{analyzing ? stage : "Hasil akan muncul di panel kanan setelah analisis selesai."}</p>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-5 text-[#6a7463] sm:text-xs">{selectedFile ? "Dokumen siap diproses." : "Pilih file PDF terlebih dahulu sebelum memulai analisis."}</p>
              <div className="flex items-center gap-2">
                {analyzing ? (
                  <button type="button" onClick={handleCancel} className="focus-ring inline-flex items-center justify-center rounded-full border border-[#d7b8b6] bg-[#fbefee] px-5 py-2.5 text-xs font-medium text-[#8a3a37] transition-colors duration-300 hover:bg-[#f7e4e2] sm:px-6 sm:py-3 sm:text-[13px]">Batalkan</button>
                ) : null}
                <button type="button" onClick={() => void handleAnalyze()} disabled={!canAnalyze} aria-busy={analyzing} className="focus-ring inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#55624d] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-300 hover:bg-[#46523f] disabled:cursor-not-allowed disabled:opacity-50 sm:px-6 sm:py-3">
                  {analyzing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowUp className="h-4 w-4" aria-hidden="true" />}
                  <span>{analyzing ? "Memproses..." : "Analisis Dokumen"}</span>
                </button>
              </div>
            </div>
          </div>

          <div id="riwayat" className="scroll-mt-24 rounded-xl border border-[#d8ddd2] bg-[#ffffff] p-4 sm:p-5 lg:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-[#6a7463] uppercase sm:text-xs">Riwayat Lokal</p>
                <h2 className="mt-2 font-display text-xl leading-snug font-semibold text-[#42503d] sm:text-2xl lg:text-[26px]">Analisis Tersimpan</h2>
                <p className="mt-2 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">Maksimal 25 riwayat tersimpan di browser ini.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#f2f4ed] px-3 py-1.5 text-xs font-medium text-[#5f665a] tabular-meta sm:text-[13px]">{history.length} / 25</span>
                {history.length > 0 ? (
                  <button type="button" onClick={() => setHistory(clearHistory())} className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#d7b8b6] bg-[#fbefee] px-3 py-2 text-xs font-medium text-[#8a3a37] sm:text-[13px] transition-colors duration-300 hover:bg-[#f7e4e2]">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bersihkan</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4">
              <button type="button" onClick={() => setShowHistory((v) => !v)} className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#d4dacd] bg-white px-3 py-2 text-xs font-medium text-[#55624d] sm:text-[13px] transition-colors duration-300 hover:bg-[#f2f4ed]" aria-expanded={showHistory} aria-controls="history-list">
                <History className="h-4 w-4" aria-hidden="true" />
                <span>{showHistory ? "Sembunyikan riwayat" : "Tampilkan riwayat"}</span>
              </button>
            </div>

            <AnimatePresence initial={false}>
              {showHistory ? (
                <motion.div id="history-list" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                  <div className="mt-4 space-y-3">
                    {history.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#d4dacd] bg-[#fbfcf9] p-5 py-8 text-center sm:p-6">
                        <p className="font-display text-xl font-semibold text-[#6a7463] sm:text-2xl">Belum ada riwayat</p>
                        <p className="mt-2 max-w-prose text-[14px] leading-[1.65] text-[#6a7463] sm:text-[15px] sm:leading-[1.7]">Hasil analisis yang sudah selesai akan muncul di sini.</p>
                      </div>
                    ) : (
                      history.map((h) => (
                        <div key={h.id} className="rounded-xl border border-[#dde3d7] bg-[#fbfcf9] p-4 transition-colors duration-300 hover:bg-[#f6f8f2]">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <button type="button" className="focus-ring min-w-0 flex-1 rounded-md text-left" onClick={() => { showResult({ key: h.id, fileName: h.fileName || h.filename || "Dokumen", timestamp: h.timestamp, text: h.result || h.resultText || "", modelUsed: h.modelUsed, citationStyle: h.citationStyle, prompt: h.prompt || h.question || "" }, { scroll: true, openModal: false }); }}>
                              <p className="min-w-0 max-w-full truncate text-sm font-semibold text-[#42503d] sm:text-[15px]">{h.fileName || h.filename || "Dokumen"}</p>
                              <p className="mt-1 line-clamp-2 text-[11px] leading-[1.6] text-[#5f665a] sm:text-xs">{h.prompt || h.question || "(Tanpa instruksi khusus)"}</p>
                              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#6a7463] sm:text-xs">
                                <span className="inline-flex items-center gap-1.5 tabular-meta"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" />{formatDate(h.timestamp)}</span>
                                <span className="rounded-full bg-[#f2f4ed] px-2 py-1 text-[#55624d]">{h.citationStyle === "human" ? "/human" : h.citationStyle === "natural" ? "/natural" : "default"}</span>
                              </div>
                            </button>
                            <button type="button" onClick={() => setHistory(removeHistoryItem(h.id))} className="focus-ring inline-flex w-fit items-center gap-2 self-start rounded-full border border-[#e1c7c5] bg-[#fbefee] px-3 py-2 text-xs font-medium text-[#8a3a37] sm:text-[13px] transition-colors duration-300 hover:bg-[#f7e4e2]" aria-label="Hapus riwayat ini">
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Hapus
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-7" ref={resultSectionRef}>
          <div id="hasil" className="scroll-mt-24">
            <AnimatePresence mode="wait" initial={false}>
              {activeResult ? (
                <motion.div key={activeResult.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
                  <AnalysisResultView mode="inline" resultKey={activeResult.key} fileName={activeResult.fileName} timestamp={activeResult.timestamp} text={activeResult.text} modelUsed={activeResult.modelUsed} citationStyle={activeResult.citationStyle} prompt={activeResult.prompt} fileSize={activeResult.fileSize} onExpand={() => setModalOpen(true)} />
                </motion.div>
              ) : (
                <motion.div key="empty-result" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="rounded-xl border border-[#d8ddd2] bg-[#ffffff] p-4 sm:p-5 lg:p-6">
                  <p className="text-[11px] font-semibold tracking-wide text-[#6a7463] uppercase sm:text-xs">Hasil Analisis</p>
                  <h2 className="mt-3 font-display text-xl leading-snug font-semibold text-[#42503d] sm:text-2xl lg:text-[26px]">Hasil akan muncul di sini.</h2>
                  <p className="mt-4 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">Setelah dokumen dianalisis, ringkasan, poin penting, analisis, sitasi, dan glosarium akan tampil dalam format yang rapi dan mudah dibaca.</p>
                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      { title: "Ringkasan Eksekutif", desc: "Gambaran singkat isi dokumen." },
                      { title: "Poin-Poin Utama", desc: "Temuan penting dalam daftar yang jelas." },
                      { title: "Analisis & Detail", desc: "Penjelasan lebih dalam dari isi dokumen." },
                      { title: "Sitasi & Glosarium", desc: "Rujukan halaman dan istilah penting." },
                    ].map((item) => (
                      <div key={item.title} className="rounded-xl bg-[#f2f4ed] p-4 sm:p-5">
                        <p className="font-display text-lg leading-snug font-semibold text-[#55624d] sm:text-xl">{item.title}</p>
                        <p className="mt-2 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 rounded-xl border border-[#dde3d7] bg-[#fbfcf9] p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#42503d] sm:text-[13px]">Tips penggunaan</p>
                    <p className="mt-2 max-w-prose text-[14px] leading-[1.65] text-[#5f665a] sm:text-[15px] sm:leading-[1.7]">Gunakan instruksi yang spesifik, misalnya minta ringkasan per bab, daftar risiko, atau kutipan halaman untuk klaim tertentu.</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <ResultModal open={modalOpen} onClose={() => setModalOpen(false)} resultKey={activeResult?.key} fileName={activeResult?.fileName} timestamp={activeResult?.timestamp ?? null} text={activeResult?.text || ""} modelUsed={activeResult?.modelUsed} citationStyle={activeResult?.citationStyle} prompt={activeResult?.prompt} fileSize={activeResult?.fileSize} />
    </motion.section>
  );
}
