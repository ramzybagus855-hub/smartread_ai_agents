"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUp,
  BookOpenCheck,
  Clock3,
  FileText,
  FileUp,
  History,
  Loader2,
  Trash2,
} from "lucide-react";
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
  { value: "default", label: "Default", prefix: "", hint: "Ringkas dan terstruktur." },
  { value: "human", label: "/human", prefix: "/human ", hint: "Hangat, jelas, mudah dipahami." },
  { value: "natural", label: "/natural", prefix: "/natural ", hint: "Mengalir, lugas, profesional." },
];

const MAX_INLINE_BYTES = 3 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PROMPT_CHARS = 4000;
const DEFAULT_PROMPT = "Analisis dokumen ini secara menyeluruh. Buat ringkasan eksekutif, poin-poin utama, analisis detail penting, serta sitasi/referensi bagian yang relevan.";

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };
const SPRING_SOFT = { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.8 };

type ActiveResult = {
  fileName: string;
  timestamp: number | null;
  text: string;
  modelUsed?: string;
  citationStyle: CitationStyle;
  prompt?: string;
  /** Stable identity for the current result (used to reset accordion). */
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

  // When an active result is set/changed and a scroll was requested, scroll smoothly to it.
  useEffect(() => {
    if (!pendingScrollRef.current || !activeResult) return;
    pendingScrollRef.current = false;
    // Wait a frame so the section is laid out.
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
      ? "File lebih dari 3 MB: diunggah langsung ke Gemini (resumable) agar tidak lewat batas body Vercel, lalu dianalisis."
      : "File siap dianalisis (≤3 MB dikirim langsung).");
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
    setStage("1/3 Mengunggah & memvalidasi dokumen...");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let fileUri: string | undefined;
      let fileBase64: string | undefined;
      const mimeType = selectedFile.type || "application/pdf";
      const fileName = sanitizeDisplayName(selectedFile.name);

      // Stage 1: upload/prepare
      if (selectedFile.size <= MAX_INLINE_BYTES) {
        const inline = await uploadSmallFileInline({ file: selectedFile });
        fileBase64 = inline.fileBase64;
      } else {
        setStage("1/3 Mengunggah dokumen besar ke Gemini File API...");
        const uploaded = await uploadLargeFileResumable({
          file: selectedFile,
          signal: controller.signal,
        });
        fileUri = uploaded.fileUri;
      }

      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");

      // Stage 2: analyze
      setStageIndex(2);
      setStage("2/3 AI sedang membedah isi dokumen...");

      const result = await analyzeDocument({
        message: trimmedPrompt,
        fileUri,
        fileBase64,
        mimeType,
        filename: fileName,
        citationStyle: styleForSend,
        signal: controller.signal,
      });

      // Stage 3: finalize
      setStageIndex(3);
      setStage("3/3 Menyusun sitasi & ringkasan...");

      const finalText = (result.text || "").trim();
      if (!finalText) throw new Error("AI tidak menghasilkan jawaban. Coba ulangi analisis.");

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
        },
        { scroll: true, openModal: false }
      );
      setNotice("Analisis selesai. Hasil ditampilkan di bawah.");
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

  const connectionLabel = localHealth?.connected ? "Online" : "Offline";

  return (
    <motion.section
      id="workspace"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SOFT}
      className="space-y-6"
    >
      <div className="glass-panel rounded-[28px] overflow-hidden">
        <div className="border-b border-white/10 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Lapis Kerja</p>
              <h3 className="text-[1.2rem] font-semibold tracking-[-0.015em] text-[#E5FFF5] sm:text-[1.35rem]">
                Upload PDF, analisis, dapatkan ringkasan bersitasi
              </h3>
              <p className="max-w-[60ch] text-[13px] leading-[1.7] text-[#DDF7F2]/62">
                Mendukung PDF hingga 20 MB. File besar diproses lewat Gemini File API agar stabil di Vercel.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:pt-1">
              <span className="pill-outline inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] tabular-meta">
                <span className={`h-1.5 w-1.5 rounded-full ${localHealth?.connected ? "bg-[#73D9C2] shadow-[0_0_0_3px_rgba(115,217,194,0.12)]" : "bg-amber-200 shadow-[0_0_0_3px_rgba(253,230,138,0.10)]"}`} />
                Backend {checking ? "..." : connectionLabel}
              </span>
              <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
                onClick={() => void refreshHealth()}
                className="pill-outline btn-sheen focus-ring rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1]">
                <span>Cek koneksi</span>
              </motion.button>
            </div>
          </div>
        </div>

        <div className="space-y-6 px-4 py-5 sm:px-6 sm:py-6">
          {/* Upload */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <label className="text-[13px] font-medium tracking-[0.01em] text-[#E5FFF5]">Dokumen PDF</label>
                <p className="mt-0.5 text-[11px] text-[#DDF7F2]/52">Unggah satu dokumen untuk dianalisis.</p>
              </div>
              <span className="text-[11px] font-normal text-[#DDF7F2]/55 tabular-meta">Maks. 20 MB</span>
            </div>

            <motion.div
              onDrop={onDropFile}
              onDragOver={onDragOverZone}
              onDragEnter={onDragOverZone}
              onDragLeave={onDragLeaveZone}
              animate={isDragOver ? { scale: 1.01 } : { scale: 1 }}
              transition={SPRING}
              className={`relative rounded-2xl border px-3.5 py-3.5 sm:px-4 transition-colors duration-200 ${
                isDragOver
                  ? "border-[#73D9C2]/70 bg-[#16A6B6]/[0.10] shadow-[0_0_0_1px_rgba(115,217,194,0.35),0_0_40px_rgba(22,166,182,0.18),inset_0_1px_0_rgba(255,255,255,0.16)]"
                  : "border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(229,255,245,0.015))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              }`}
            >
              <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center">
                <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" className="hidden"
                  onChange={(e) => onPickFile(e.target.files?.[0] || null)} />
                <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
                  onClick={() => fileInputRef.current?.click()}
                  className="pill-outline btn-sheen focus-ring inline-flex items-center gap-2 self-start rounded-full px-4 py-2.5 text-sm font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1]">
                  <FileUp className="h-4 w-4 text-[#73D9C2]" />
                  <span>{selectedFile ? "Ganti PDF" : "Pilih PDF"}</span>
                </motion.button>

                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  {selectedFile ? (
                    <>
                      <span className="pill-outline inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5]">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#73D9C2]" />
                        <span className="truncate">{sanitizeDisplayName(selectedFile.name)}</span>
                      </span>
                      <span className="inline-flex items-center rounded-full border border-[#73D9C2]/30 bg-[#16A6B6]/12 px-3 py-1.5 text-[11px] font-medium text-[#BFF7EA] tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                        {formatBytes(selectedFile.size)}
                      </span>
                    </>
                  ) : (
                    <p className="text-[12px] text-[#DDF7F2]/45">
                      {isDragOver ? "Lepaskan PDF untuk memilih." : "Tarik & lepas PDF ke area ini, atau pilih manual."}
                    </p>
                  )}
                </div>
              </div>
            </motion.div>

            <AnimatePresence mode="wait">
              {errorMsg ? (
                <motion.div key="err" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={SPRING_SOFT}
                  className="flex items-start gap-2.5 rounded-2xl border border-amber-200/20 bg-amber-200/[0.08] px-3.5 py-3 text-[12px] leading-[1.7] text-amber-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-100/90" />
                  <span>{errorMsg}</span>
                </motion.div>
              ) : notice ? (
                <motion.div key="notice" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={SPRING_SOFT}
                  className="rounded-2xl border border-[#73D9C2]/22 bg-[#16A6B6]/[0.09] px-3.5 py-3 text-[12px] leading-[1.7] font-normal text-[#D9F8F2] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  {notice}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="h-px bg-gradient-to-r from-transparent via-white/12 to-transparent" />

          {/* Style selector */}
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-[13px] font-medium tracking-[0.01em] text-[#E5FFF5]">Gaya sitasi</span>
                <div className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-[#071A3D]/25 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  {STYLE_OPTIONS.map((opt) => {
                    const active = activeStyle === opt.value;
                    return (
                      <button key={opt.value} type="button" onClick={() => applyStyle(opt.value)}
                        className="focus-ring relative rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors duration-150" aria-pressed={active}>
                        {active ? (
                          <motion.span layoutId="citation-style-pill"
                            className="absolute inset-0 rounded-full border border-[#73D9C2]/40 border-t-white/25 bg-[linear-gradient(180deg,rgba(115,217,194,0.28),rgba(22,166,182,0.22))] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_rgba(22,166,182,0.18)]"
                            transition={SPRING} />
                        ) : null}
                        <span className={`relative z-10 ${active ? "text-[#F2FFFB]" : "text-[#DDF7F2]/68 hover:text-[#E5FFF5]"}`}>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] leading-[1.7] text-[#DDF7F2]/58 sm:max-w-[280px] sm:text-right">
                <span className="text-[#DDF7F2]/78">{activeStyleMeta.label}:</span> {activeStyleMeta.hint}
              </p>
            </div>
          </div>

          {/* Prompt */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <label htmlFor="prompt-input" className="text-[13px] font-medium tracking-[0.01em] text-[#E5FFF5]">Instruksi analisis</label>
                <p className="mt-0.5 text-[11px] text-[#DDF7F2]/50">Tulis pertanyaan atau fokus analisis untuk dokumen ini.</p>
              </div>
              <span className={`text-[11px] tabular-meta ${prompt.length > MAX_PROMPT_CHARS ? "text-amber-200" : "text-[#DDF7F2]/48"}`}>
                {prompt.length}/{MAX_PROMPT_CHARS}
              </span>
            </div>
            <div className="group rounded-2xl border border-white/14 border-t-white/20 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(229,255,245,0.02))] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition-[border-color,box-shadow] duration-200 focus-within:border-[#73D9C2]/45 focus-within:shadow-[0_0_0_1px_rgba(115,217,194,0.18),0_0_28px_rgba(22,166,182,0.10),inset_0_1px_0_rgba(255,255,255,0.12)]">
              <textarea
                id="prompt-input"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value.slice(0, MAX_PROMPT_CHARS + 200))}
                onKeyDown={onPromptKeyDown}
                rows={4}
                maxLength={MAX_PROMPT_CHARS + 200}
                placeholder="Contoh: Rangkum poin penting dokumen ini dan sebutkan sitasi halamannya..."
                className="min-h-[112px] w-full resize-y bg-transparent px-2.5 py-2.5 text-[14px] font-normal leading-[1.75] text-[#E5FFF5] placeholder:text-[#DDF7F2]/34 outline-none"
                disabled={analyzing}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-1.5 pt-2.5">
                <p className="text-[10px] font-normal tracking-[0.01em] text-[#DDF7F2]/48">
                  <span className="tabular-meta">Ctrl+Enter</span> untuk analisis
                </p>
                <div className="flex items-center gap-2">
                  {analyzing ? (
                    <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={handleCancel}
                      className="focus-ring inline-flex items-center gap-2 rounded-full border border-rose-200/28 bg-rose-300/[0.08] px-4 py-2 text-sm font-medium text-rose-50 hover:bg-rose-300/[0.14]">
                      Batalkan
                    </motion.button>
                  ) : null}
                  <motion.button type="button" whileTap={{ scale: 0.97 }}
                    whileHover={!canAnalyze ? undefined : { y: -1, boxShadow: "0 10px 28px rgba(22,166,182,0.28), inset 0 1px 0 rgba(255,255,255,0.45)" }}
                    transition={SPRING}
                    onClick={() => void handleAnalyze()}
                    disabled={!canAnalyze}
                    className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-[#73D9C2]/45 border-t-white/35 bg-gradient-to-r from-[#16A6B6] to-[#73D9C2] px-5 py-2.5 text-sm font-semibold text-[#04233F] shadow-[0_8px_22px_rgba(22,166,182,0.20),inset_0_1px_0_rgba(255,255,255,0.42)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none">
                    {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                    <span>{analyzing ? "Memproses..." : "Analisis Dokumen"}</span>
                  </motion.button>
                </div>
              </div>
            </div>
            {!selectedFile ? (
              <p className="text-[11px] font-normal leading-[1.7] text-[#F7E7A1]/88">Pilih file PDF terlebih dahulu sebelum memulai analisis.</p>
            ) : null}
          </div>

          {/* Progress */}
          <AnimatePresence>
            {analyzing ? (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={SPRING_SOFT}
                className="rounded-2xl border border-[#16A6B6]/22 border-t-white/20 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(7,26,61,0.45))] px-4 py-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_30px_rgba(3,10,28,0.18)]" role="status" aria-live="polite">
                <div className="flex items-start gap-3.5">
                  <div className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center">
                    <motion.span className="absolute inset-0 rounded-full bg-[#16A6B6]/25 blur-md" animate={{ scale: [1, 1.35, 1], opacity: [0.4, 0.9, 0.4] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
                    <motion.span className="absolute inset-[6px] rounded-full bg-gradient-to-br from-[#16A6B6]/80 to-[#73D9C2]/80" animate={{ scale: [0.96, 1.05, 0.96], opacity: [0.85, 1, 0.85] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
                    <span className="relative h-2 w-2 rounded-full bg-[#E5FFF5]/92 shadow-[0_0_12px_rgba(229,255,245,0.95)]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium tracking-[-0.01em] text-[#E5FFF5]">Memproses analisis</p>
                    <p className="mt-1 text-[12px] leading-[1.7] font-normal text-[#DDF7F2]/75">{stage}</p>
                    <div className="mt-3 flex gap-2">
                      {[1, 2, 3].map((n) => (
                        <div key={n} className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${stageIndex >= n ? "bg-gradient-to-r from-[#16A6B6] to-[#73D9C2] shadow-[0_0_10px_rgba(115,217,194,0.35)]" : "bg-white/10"}`} />
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {/* Inline result (shown after analysis / when opening history) */}
      <AnimatePresence initial={false}>
        {activeResult ? (
          <motion.div
            key="inline-result"
            ref={resultSectionRef}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={SPRING_SOFT}
            className="scroll-mt-24"
          >
            <AnalysisResultView
              mode="inline"
              resultKey={activeResult.key}
              fileName={activeResult.fileName}
              timestamp={activeResult.timestamp}
              text={activeResult.text}
              modelUsed={activeResult.modelUsed}
              citationStyle={activeResult.citationStyle}
              prompt={activeResult.prompt}
              onExpand={() => setModalOpen(true)}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* History */}
      <div className="glass-panel rounded-[28px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
          <div className="space-y-1">
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Riwayat Analisis</p>
            <p className="text-[13px] leading-[1.7] text-[#DDF7F2]/62">Tersimpan otomatis (maks 25). Klik item untuk membuka hasil.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {history.length > 0 ? (
              <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
                onClick={() => setHistory(clearHistory())}
                className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-rose-200/25 bg-rose-300/[0.08] px-3.5 py-2 text-[12px] font-medium text-rose-50 hover:bg-rose-300/[0.14]">
                <Trash2 className="h-4 w-4" />
                <span>Bersihkan Riwayat</span>
              </motion.button>
            ) : null}
            <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
              onClick={() => setShowHistory((v) => !v)}
              className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.05] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] hover:bg-white/[0.10]">
              <History className="h-4 w-4 text-[#73D9C2]" />
              <span>{showHistory ? "Sembunyikan" : "Tampilkan"}</span>
            </motion.button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showHistory ? (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }} className="px-4 py-4 sm:px-6">
              {history.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 bg-white/[0.02] px-5 py-8 text-center">
                  <BookOpenCheck className="mx-auto h-8 w-8 text-[#73D9C2]/60" />
                  <p className="mt-3 text-[13px] text-[#DDF7F2]/65">Belum ada riwayat. Jalankan analisis untuk menyimpannya otomatis.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {history.map((h) => (
                    <div key={h.id} className="group flex flex-col gap-3 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3 transition-colors hover:bg-white/[0.05] sm:flex-row sm:items-center sm:justify-between">
                      <button type="button" className="focus-ring min-w-0 flex-1 text-left"
                        onClick={() => {
                          showResult(
                            {
                              key: h.id,
                              fileName: h.fileName || h.filename || "Dokumen",
                              timestamp: h.timestamp,
                              text: h.result || h.resultText || "",
                              modelUsed: h.modelUsed,
                              citationStyle: h.citationStyle,
                              prompt: h.prompt || h.question || "",
                            },
                            { scroll: true, openModal: false }
                          );
                        }}>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-medium text-[#E5FFF5]">{h.fileName || h.filename || "Dokumen"}</p>
                          {h.modelUsed ? (
                            <span className="rounded-full border border-[#73D9C2]/25 bg-[#73D9C2]/10 px-2 py-0.5 text-[10px] font-medium text-[#BFF7EA] tabular-meta">{h.modelUsed}</span>
                          ) : null}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#DDF7F2]/70">{h.prompt || h.question || "(tanpa instruksi)"}</p>
                        <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[#DDF7F2]/55 tabular-meta">
                          <Clock3 className="h-3.5 w-3.5" />
                          {formatDate(h.timestamp)}
                        </p>
                      </button>
                      <motion.button type="button" whileTap={{ scale: 0.97 }} whileHover={{ y: -1 }} transition={SPRING}
                        onClick={() => setHistory(removeHistoryItem(h.id))}
                        className="focus-ring inline-flex w-fit items-center gap-2 self-start rounded-full border border-rose-200/25 bg-rose-300/[0.08] px-3 py-1.5 text-[11px] font-medium text-rose-50 hover:bg-rose-300/[0.14]"
                        aria-label="Hapus riwayat ini">
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </motion.button>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <ResultModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        resultKey={activeResult?.key}
        fileName={activeResult?.fileName}
        timestamp={activeResult?.timestamp ?? null}
        text={activeResult?.text || ""}
        modelUsed={activeResult?.modelUsed}
        citationStyle={activeResult?.citationStyle}
        prompt={activeResult?.prompt}
      />
    </motion.section>
  );
}
