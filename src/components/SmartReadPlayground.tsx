"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ArrowUp, Clock3, FileText, FileUp, History, Loader2, Trash2, X } from "lucide-react";
import {
  analyzeDocument,
  checkBackendHealth,
  getApiBaseUrl,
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
  apiBaseUrl: string;
}

const STYLE_OPTIONS: Array<{ value: CitationStyle; label: string; prefix: string; hint: string }> = [
  { value: "default", label: "default", prefix: "", hint: "Standar terstruktur" },
  { value: "human", label: "/human", prefix: "/human ", hint: "Ringkas dan komunikatif" },
  { value: "natural", label: "/natural", prefix: "/natural ", hint: "Mengalir dan natural" },
];

const MAX_INLINE_BYTES = 3 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PROMPT_CHARS = 4000;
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

export function SmartReadPlayground({ health, apiBaseUrl }: Props) {
  const [localHealth, setLocalHealth] = useState<BackendHealthStatus | null>(health);
  const [checking, setChecking] = useState(false);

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

  const refreshHealth = async () => {
    setChecking(true);
    setLocalHealth(await checkBackendHealth(apiBaseUrl || getApiBaseUrl()));
    setChecking(false);
  };

  const onPickFile = (file: File | null) => {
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
    if (!selectedFile || analyzing) return;
    const trimmedPrompt = prompt.trim() || DEFAULT_PROMPT;
    if (trimmedPrompt.length > MAX_PROMPT_CHARS) {
      setErrorMsg(`Instruksi terlalu panjang (maks ${MAX_PROMPT_CHARS} karakter).`);
      return;
    }

    const styleForSend = detectPrefixStyle(trimmedPrompt) ?? citationStyle;
    setAnalyzing(true);
    setErrorMsg("");
    setNotice("");
    setStageIndex(1);
    setStage("1/3 Menyiapkan dokumen...");

    const controller = new AbortController();
    abortRef.current = controller;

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
        setNotice("Analisis dibatalkan.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Gagal menganalisis dokumen. Silakan coba lagi.");
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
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
      className="rounded-[28px] bg-[#f2f4ed] p-3 sm:p-6 lg:p-8"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 items-start">
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="rounded-2xl border border-[#d8ddd2] bg-[#ffffff] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#6a7463] uppercase">Langkah 1</p>
                <h2 className="mt-2 font-display text-[30px] leading-none font-semibold text-[#42503d]">Dokumen PDF</h2>
                <p className="mt-2 text-[13px] leading-6 text-[#5f665a]">Unggah satu file PDF untuk dianalisis.</p>
              </div>
              <span className="shrink-0 rounded-full bg-[#f2f4ed] px-3 py-1.5 text-[11px] font-medium text-[#5f665a] tabular-meta">Maks. 20 MB</span>
            </div>

            <div
              onDrop={onDropFile}
              onDragOver={onDragOverZone}
              onDragEnter={onDragOverZone}
              onDragLeave={onDragLeaveZone}
              className={`mt-5 rounded-2xl border border-dashed p-4 transition-colors duration-300 ${isDragOver ? "border-[#7a8a72] bg-[#eef3e8]" : "border-[#cfd7c8] bg-[#fbfcf9]"}`}
            >
              <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => onPickFile(e.target.files?.[0] || null)} />
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  {selectedFile ? (
                    <div id="uploaded-file-wrapper" className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                      <span className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-full bg-[#d9e7cd] px-3 py-2 text-[12px] font-medium text-[#2f3f2a]">
                        <FileText className="h-4 w-4 shrink-0 text-[#55624d]" aria-hidden="true" />
                        <span id="active-file-name" className="min-w-0 max-w-full truncate" title={sanitizeDisplayName(selectedFile.name)}>{sanitizeDisplayName(selectedFile.name)}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center rounded-full bg-[#f2f4ed] px-3 py-2 text-[11px] font-medium text-[#5f665a] tabular-meta">{formatBytes(selectedFile.size)}</span>
                    </div>
                  ) : (
                    <div>
                      <p className="text-[14px] font-medium text-[#42503d]">Tarik file PDF ke sini</p>
                      <p className="mt-1 text-[12px] leading-6 text-[#5f665a]">{isDragOver ? "Lepaskan file untuk memilihnya." : "Atau pilih file dari perangkat Anda."}</p>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedFile ? (
                    <button type="button" onClick={() => onPickFile(null)} className="focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#d4dacd] bg-white text-[#6a7463] transition-colors duration-300 hover:bg-[#f2f4ed]" aria-label="Hapus file terpilih" title="Hapus file">
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button type="button" onClick={() => fileInputRef.current?.click()} className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#c5c8be] bg-white px-4 py-2.5 text-[13px] font-medium text-[#42503d] transition-colors duration-300 hover:bg-[#f2f4ed]">
                    <FileUp className="h-4 w-4 text-[#55624d]" aria-hidden="true" />
                    <span>{selectedFile ? "Ganti file" : "Pilih file PDF"}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <AnimatePresence mode="wait">
                {errorMsg ? (
                  <motion.div key="err" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="flex items-start gap-2.5 rounded-xl border border-[#efcfcc] bg-[#fbeae8] px-3.5 py-3 text-[12px] leading-6 text-[#7f2f2c]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </motion.div>
                ) : notice ? (
                  <motion.div key="notice" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} className="rounded-xl border border-[#d7e5d3] bg-[#eef5eb] px-3.5 py-3 text-[12px] leading-6 text-[#35533a]">
                    {notice}
                  </motion.div>
                ) : null}
              </AnimatePresence>
              <p className="text-[11px] leading-5 text-[#6a7463] tabular-meta">File di atas 3 MB diproses bertahap agar unggahan tetap stabil.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#d8ddd2] bg-[#ffffff] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#6a7463] uppercase">Langkah 2</p>
                <h2 className="mt-2 font-display text-[30px] leading-none font-semibold text-[#42503d]">Instruksi &amp; Gaya</h2>
                <p className="mt-2 text-[13px] leading-6 text-[#5f665a]">Tulis fokus analisis, lalu pilih gaya bahasa hasil.</p>
              </div>
              <div className="hidden sm:block text-right">
                <p className="text-[11px] text-[#6a7463]">Status layanan</p>
                <p className={`mt-1 text-[12px] font-medium ${localHealth?.connected ? "text-[#3f6742]" : "text-[#8a5a00]"}`}>{checking ? "Memeriksa..." : connectionLabel}</p>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-[#42503d]">Gaya sitasi &amp; bahasa</span>
                <span className="text-[12px] text-[#6a7463]">{activeStyleMeta.hint}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Pilih gaya sitasi">
                {STYLE_OPTIONS.map((opt) => {
                  const active = activeStyle === opt.value;
                  return (
                    <button key={opt.value} type="button" onClick={() => applyStyle(opt.value)} className={`focus-ring rounded-full px-4 py-2 text-[12px] font-medium transition-colors duration-300 ${active ? "bg-[#55624d] text-white" : "bg-[#f2f4ed] text-[#5f665a] hover:bg-[#e8eee2] hover:text-[#42503d]"}`} aria-pressed={active}>
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="prompt-input" className="text-[13px] font-medium text-[#42503d]">Instruksi analisis</label>
                <span className={`text-[11px] tabular-meta ${prompt.length > MAX_PROMPT_CHARS ? "text-[#9e3f3b]" : "text-[#6a7463]"}`}>{prompt.length}/{MAX_PROMPT_CHARS}</span>
              </div>
              <textarea id="prompt-input" value={prompt} onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_CHARS + 200))} onKeyDown={onPromptKeyDown} rows={5} maxLength={MAX_PROMPT_CHARS + 200} placeholder="Contoh: Rangkum poin penting dokumen ini dan sebutkan sitasi halamannya..." className="mt-2 min-h-[132px] w-full rounded-2xl border border-[#d4dacd] bg-[#f8faf3] px-4 py-3 text-[14px] leading-7 text-[#191c18] placeholder:text-[#7a8275] outline-none transition-colors duration-300 focus:border-[#98a68e] focus:bg-white" disabled={analyzing} />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#6a7463]">Tekan <span className="tabular-meta">Ctrl + Enter</span> untuk mulai analisis.</p>
                <button type="button" onClick={() => void refreshHealth()} className="focus-ring text-[11px] font-medium text-[#55624d] underline decoration-[#b8c7ae] underline-offset-2 hover:decoration-[#55624d]">Periksa koneksi</button>
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-[#f2f4ed] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[12px] font-medium text-[#42503d]">Progres analisis</p>
                <p className="text-[11px] text-[#6a7463] tabular-meta">{analyzing ? `Tahap ${stageIndex}/3` : "Siap saat Anda mulai"}</p>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#dce3d6]">
                <div className="h-full rounded-full bg-[#7f9574] transition-all duration-500" style={{ width: `${analyzing ? Math.max(12, stageIndex * 33.4) : 0}%` }} />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5 text-xs text-[#5f665a] sm:gap-2 sm:text-sm">
                {["Siapkan", "Analisis", "Rapikan"].map((label, idx) => {
                  const n = (idx + 1) as 1 | 2 | 3;
                  const done = stageIndex >= n;
                  return (
                    <div key={label} className={`min-w-0 rounded-lg px-2 py-2 text-center sm:text-left ${done ? "bg-[#dfe9d8] text-[#42503d]" : "bg-[#ecefe8]"}`}>
                      <span className="tabular-meta">{n}.</span> <span className="break-words">{label}</span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 min-h-[20px] text-[12px] leading-6 text-[#5f665a]" aria-live="polite">{analyzing ? stage : "Hasil akan muncul di panel kanan setelah analisis selesai."}</p>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-5 text-[#6a7463]">{selectedFile ? "Dokumen siap diproses." : "Pilih file PDF terlebih dahulu sebelum memulai analisis."}</p>
              <div className="flex items-center gap-2">
                {analyzing ? (
                  <button type="button" onClick={handleCancel} className="focus-ring inline-flex items-center justify-center rounded-full border border-[#d7b8b6] bg-[#fbefee] px-4 py-2.5 text-[13px] font-medium text-[#8a3a37] transition-colors duration-300 hover:bg-[#f7e4e2]">Batalkan</button>
                ) : null}
                <button type="button" onClick={() => void handleAnalyze()} disabled={!canAnalyze} className="focus-ring inline-flex items-center justify-center gap-2 rounded-full bg-[#55624d] px-5 py-3 text-[14px] font-semibold text-white transition-colors duration-300 hover:bg-[#46523f] disabled:cursor-not-allowed disabled:opacity-50">
                  {analyzing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowUp className="h-4 w-4" aria-hidden="true" />}
                  <span>{analyzing ? "Memproses..." : "Analisis Dokumen"}</span>
                </button>
              </div>
            </div>
          </div>

          <div id="riwayat" className="rounded-2xl border border-[#d8ddd2] bg-[#ffffff] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#6a7463] uppercase">Riwayat Lokal</p>
                <h2 className="mt-2 font-display text-[30px] leading-none font-semibold text-[#42503d]">Analisis Tersimpan</h2>
                <p className="mt-2 text-[13px] leading-6 text-[#5f665a]">Maksimal 25 riwayat tersimpan di browser ini.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#f2f4ed] px-3 py-1.5 text-[11px] font-medium text-[#5f665a] tabular-meta">{history.length} / 25</span>
                {history.length > 0 ? (
                  <button type="button" onClick={() => setHistory(clearHistory())} className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#d7b8b6] bg-[#fbefee] px-3 py-2 text-[11px] font-medium text-[#8a3a37] transition-colors duration-300 hover:bg-[#f7e4e2]">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Bersihkan</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4">
              <button type="button" onClick={() => setShowHistory((v) => !v)} className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#d4dacd] bg-white px-3 py-2 text-[12px] font-medium text-[#55624d] transition-colors duration-300 hover:bg-[#f2f4ed]" aria-expanded={showHistory} aria-controls="history-list">
                <History className="h-4 w-4" aria-hidden="true" />
                <span>{showHistory ? "Sembunyikan riwayat" : "Tampilkan riwayat"}</span>
              </button>
            </div>

            <AnimatePresence initial={false}>
              {showHistory ? (
                <motion.div id="history-list" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                  <div className="mt-4 space-y-3">
                    {history.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#d4dacd] bg-[#fbfcf9] px-5 py-8 text-center">
                        <p className="font-display text-[28px] font-semibold text-[#6a7463]">Belum ada riwayat</p>
                        <p className="mt-2 text-[13px] leading-6 text-[#6a7463]">Hasil analisis yang sudah selesai akan muncul di sini.</p>
                      </div>
                    ) : (
                      history.map((h) => (
                        <div key={h.id} className="rounded-2xl border border-[#dde3d7] bg-[#fbfcf9] p-4 transition-colors duration-300 hover:bg-[#f6f8f2]">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <button type="button" className="focus-ring min-w-0 flex-1 rounded-md text-left" onClick={() => { showResult({ key: h.id, fileName: h.fileName || h.filename || "Dokumen", timestamp: h.timestamp, text: h.result || h.resultText || "", modelUsed: h.modelUsed, citationStyle: h.citationStyle, prompt: h.prompt || h.question || "" }, { scroll: true, openModal: false }); }}>
                              <p className="truncate text-[15px] font-semibold text-[#42503d]">{h.fileName || h.filename || "Dokumen"}</p>
                              <p className="mt-1 line-clamp-2 text-[12px] leading-6 text-[#5f665a]">{h.prompt || h.question || "(Tanpa instruksi khusus)"}</p>
                              <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#6a7463]">
                                <span className="inline-flex items-center gap-1.5 tabular-meta"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" />{formatDate(h.timestamp)}</span>
                                <span className="rounded-full bg-[#f2f4ed] px-2 py-1 text-[#55624d]">{h.citationStyle === "human" ? "/human" : h.citationStyle === "natural" ? "/natural" : "default"}</span>
                              </div>
                            </button>
                            <button type="button" onClick={() => setHistory(removeHistoryItem(h.id))} className="focus-ring inline-flex w-fit items-center gap-2 self-start rounded-full border border-[#e1c7c5] bg-[#fbefee] px-3 py-2 text-[11px] font-medium text-[#8a3a37] transition-colors duration-300 hover:bg-[#f7e4e2]" aria-label="Hapus riwayat ini">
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

        <div className="lg:col-span-7" ref={resultSectionRef}>
          <div id="hasil" className="scroll-mt-24">
            <AnimatePresence mode="wait" initial={false}>
              {activeResult ? (
                <motion.div key={activeResult.key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
                  <AnalysisResultView mode="inline" resultKey={activeResult.key} fileName={activeResult.fileName} timestamp={activeResult.timestamp} text={activeResult.text} modelUsed={activeResult.modelUsed} citationStyle={activeResult.citationStyle} prompt={activeResult.prompt} fileSize={activeResult.fileSize} onExpand={() => setModalOpen(true)} />
                </motion.div>
              ) : (
                <motion.div key="empty-result" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="rounded-[28px] border border-[#d8ddd2] bg-[#ffffff] p-6 sm:p-8">
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-[#6a7463] uppercase">Hasil Analisis</p>
                  <h2 className="mt-3 font-display text-[38px] leading-[1.05] font-semibold tracking-[-0.01em] text-[#42503d]">Hasil akan muncul di sini.</h2>
                  <p className="mt-4 max-w-2xl text-[14px] leading-7 text-[#5f665a]">Setelah dokumen dianalisis, ringkasan, poin penting, analisis, sitasi, dan glosarium akan tampil dalam format yang rapi dan mudah dibaca.</p>
                  <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      { title: "Ringkasan Eksekutif", desc: "Gambaran singkat isi dokumen." },
                      { title: "Poin-Poin Utama", desc: "Temuan penting dalam daftar yang jelas." },
                      { title: "Analisis & Detail", desc: "Penjelasan lebih dalam dari isi dokumen." },
                      { title: "Sitasi & Glosarium", desc: "Rujukan halaman dan istilah penting." },
                    ].map((item) => (
                      <div key={item.title} className="rounded-2xl bg-[#f2f4ed] p-4">
                        <p className="font-display text-[24px] leading-none font-semibold text-[#55624d]">{item.title}</p>
                        <p className="mt-2 text-[13px] leading-6 text-[#5f665a]">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-8 rounded-2xl border border-[#dde3d7] bg-[#fbfcf9] p-4">
                    <p className="text-[12px] font-medium text-[#42503d]">Tips penggunaan</p>
                    <p className="mt-2 text-[13px] leading-6 text-[#5f665a]">Gunakan instruksi yang spesifik, misalnya minta ringkasan per bab, daftar risiko, atau kutipan halaman untuk klaim tertentu.</p>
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
