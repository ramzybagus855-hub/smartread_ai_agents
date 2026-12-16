"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  Clock3,
  FileText,
  FileUp,
  History,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import {
  checkBackendHealth,
  getApiBaseUrl,
  ingestDocument,
  streamChat,
  type BackendHealthStatus,
  type CitationSource,
  type CitationStyle,
} from "@/lib/backend-client";
import { StructuredResponseCard } from "./StructuredResponseCard";
import { ResultModal } from "./ResultModal";
import {
  addHistoryItem,
  clearHistory,
  loadHistory,
  removeHistoryItem,
  type HistoryItem,
} from "@/lib/history";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  isStreaming?: boolean;
  citationStyle?: CitationStyle;
  sources?: CitationSource[];
  error?: string;
}

interface Props {
  health: BackendHealthStatus | null;
  apiBaseUrl: string;
}

const STYLE_OPTIONS: Array<{ value: CitationStyle; label: string; prefix: string; hint: string }> = [
  { value: "default", label: "Default", prefix: "", hint: "Ringkas dan terstruktur." },
  { value: "human", label: "/human", prefix: "/human ", hint: "Hangat, jelas, mudah dipahami." },
  { value: "natural", label: "/natural", prefix: "/natural ", hint: "Mengalir, lugas, profesional." },
];

const MAX_QUESTION_CHARS = 2000;
const MAX_PDF_BYTES = 10 * 1024 * 1024;

const PROCESSING_STAGES = [
  "Membaca struktur dokumen...",
  "Mengekstrak poin & referensi...",
  "Menyusun ringkasan cerdas...",
] as const;

const SPRING = { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.8 };
const SPRING_SOFT = { type: "spring" as const, stiffness: 320, damping: 28, mass: 0.8 };

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function detectPrefixStyle(text: string): CitationStyle | null {
  const t = text.trimStart().toLowerCase();
  if (t.startsWith("/human")) return "human";
  if (t.startsWith("/natural")) return "natural";
  return null;
}

function sanitizeDisplayName(name: string): string {
  return name.replace(/[^\w.\- ()\[\]]+/g, "_").slice(0, 80) || "document.pdf";
}

export function SmartReadPlayground({ health, apiBaseUrl }: Props) {
  const [localHealth, setLocalHealth] = useState<BackendHealthStatus | null>(health);
  const [checking, setChecking] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [uploadedName, setUploadedName] = useState("");
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState("");
  const [ingestOk, setIngestOk] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);

  const [citationStyle, setCitationStyle] = useState<CitationStyle>("default");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [cancelNotice, setCancelNotice] = useState("");

  // History + modal
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalData, setModalData] = useState<{
    filename: string;
    timestamp: number | null;
    text: string;
    citationStyle: CitationStyle;
    sources: CitationSource[];
    error?: string;
  } | null>(null);

  const resultEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => { setLocalHealth(health); }, [health]);
  useEffect(() => {
    // load history once
    setHistory(loadHistory());
  }, []);
  useEffect(() => {
    if (messages.length > 0 || statusText) {
      resultEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [messages, statusText]);

  // Rotate processing stage text gently while a request is running.
  useEffect(() => {
    if (!sending) return;
    let idx = 0;
    setStatusText(PROCESSING_STAGES[0]);
    const t = window.setInterval(() => {
      idx = (idx + 1) % PROCESSING_STAGES.length;
      setStatusText(PROCESSING_STAGES[idx]);
    }, 2200);
    return () => window.clearInterval(t);
  }, [sending]);

  useEffect(() => {
    return () => {
      if (cancelNoticeTimerRef.current) window.clearTimeout(cancelNoticeTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const activeStyle = useMemo(() => detectPrefixStyle(input) ?? citationStyle, [input, citationStyle]);
  const canChat = Boolean(sessionId) && !sending && input.trim().length > 0;
  const activeStyleMeta = STYLE_OPTIONS.find((o) => o.value === activeStyle) ?? STYLE_OPTIONS[0];

  const refreshHealth = async () => {
    setChecking(true);
    setLocalHealth(await checkBackendHealth(apiBaseUrl || getApiBaseUrl()));
    setChecking(false);
  };

  const onPickFile = (file: File | null) => {
    setIngestError("");
    setIngestOk("");
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const isPdfMime = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdfMime) {
      setSelectedFile(null);
      setIngestError("Hanya file PDF yang diizinkan.");
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setSelectedFile(null);
      setIngestError("Ukuran PDF melebihi batas 10 MB.");
      return;
    }
    setSelectedFile(file);
  };

  const handleIngest = async () => {
    if (!selectedFile || ingesting) return;
    setIngesting(true);
    setIngestError("");
    setIngestOk("");
    setStatusText("Memvalidasi & membaca teks PDF...");
    try {
      const result = await ingestDocument({ file: selectedFile, baseUrl: apiBaseUrl });
      setSessionId(result.session_id);
      setUploadedName(sanitizeDisplayName(result.filename || selectedFile.name));
      setPageCount(result.page_count);
      setIngestOk("Dokumen siap. Silakan ajukan pertanyaan.");
      setMessages([]);
    } catch (err) {
      setIngestError(err instanceof Error ? err.message : "Gagal mengunggah dokumen.");
    } finally {
      setIngesting(false);
      setStatusText("");
    }
  };

  const applyStyle = (style: CitationStyle) => {
    setCitationStyle(style);
    const cleaned = input.replace(/^\/(human|natural)\s*/i, "");
    const opt = STYLE_OPTIONS.find((o) => o.value === style);
    setInput((opt?.prefix || "") + cleaned);
  };

  const showCancelNotice = () => {
    setCancelNotice("Pemrosesan dibatalkan");
    if (cancelNoticeTimerRef.current) window.clearTimeout(cancelNoticeTimerRef.current);
    cancelNoticeTimerRef.current = window.setTimeout(() => setCancelNotice(""), 2500);
  };

  const handleCancel = () => {
    if (!sending) return;
    abortRef.current?.abort();
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || !sessionId || sending) return;
    if (trimmed.length > MAX_QUESTION_CHARS) {
      setStatusText("");
      setMessages((prev) => [...prev, { id: uid("e"), role: "assistant", text: "", error: `Pertanyaan terlalu panjang (maks ${MAX_QUESTION_CHARS} karakter).` }]);
      return;
    }

    const styleForSend = detectPrefixStyle(trimmed) ?? citationStyle;
    const userMsg: ChatMessage = { id: uid("u"), role: "user", text: trimmed, citationStyle: styleForSend };
    // Keep the question in the input so it can be re-run easily after cancel.
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);
    setStatusText(PROCESSING_STAGES[0]);
    setCancelNotice("");
    if (cancelNoticeTimerRef.current) {
      window.clearTimeout(cancelNoticeTimerRef.current);
      cancelNoticeTimerRef.current = null;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = "";
    let latestSources: CitationSource[] = [];
    let latestStyle: CitationStyle = styleForSend;
    let wasCancelled = false;
    try {
      await streamChat({
        message: trimmed,
        sessionId,
        citationStyle: styleForSend,
        baseUrl: apiBaseUrl,
        signal: controller.signal,
        onStatus: () => {
          // Stage rotation drives the compact status UI (per UX requirement).
        },
        onMeta: (meta) => {
          if (meta.sources?.length) latestSources = meta.sources;
          if (meta.citation_style) latestStyle = meta.citation_style;
        },
        onToken: (chunk) => {
          accumulated += chunk;
        },
        onFinal: (payload) => {
          const finalText = (payload.formatted_text_with_citations || payload.text || accumulated || "").trim();
          const finalSources = payload.sources?.length ? payload.sources : latestSources;
          const finalStyle = payload.citation_style || latestStyle;
          const assistantMsg: ChatMessage = {
            id: uid("a"),
            role: "assistant",
            text: finalText,
            isStreaming: false,
            citationStyle: finalStyle,
            sources: finalSources,
          };
          setMessages((prev) => [...prev, assistantMsg]);

          // Save history + open modal
          if (finalText) {
            const next = addHistoryItem({
              filename: uploadedName || "Dokumen",
              question: trimmed,
              resultText: finalText,
              citationStyle: finalStyle,
            });
            setHistory(next);
            setModalData({
              filename: uploadedName || "Dokumen",
              timestamp: Date.now(),
              text: finalText,
              citationStyle: finalStyle,
              sources: finalSources,
            });
            setModalOpen(true);
          }
        },
        onError: (msg) => { throw new Error(msg); },
      });
    } catch (err) {
      const isAbort =
        (err instanceof DOMException && err.name === "AbortError") ||
        (err instanceof Error && err.name === "AbortError") ||
        controller.signal.aborted;
      if (isAbort) {
        wasCancelled = true;
        // Return to idle smoothly without an error card; keep question/file for retry.
        showCancelNotice();
      } else {
        const msg = err instanceof Error ? err.message : "Gagal memproses permintaan.";
        setMessages((prev) => [
          ...prev,
          { id: uid("a"), role: "assistant", text: accumulated, isStreaming: false, citationStyle: latestStyle, sources: latestSources, error: msg },
        ]);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setSending(false);
      setStatusText("");
      if (wasCancelled) {
        // no-op: notice already shown
      }
    }
  };

  const onComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const onDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0] || null;
    onPickFile(file);
  };

  const onDragOverZone = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const onDragLeaveZone = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const next = e.relatedTarget as Node | null;
    if (next && e.currentTarget.contains(next)) return;
    setIsDragOver(false);
  };

  const connectionLabel = localHealth?.connected ? "Online" : "Offline";
  const charCount = input.length;

  return (
    <motion.section
      id="workspace"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING_SOFT}
      className="space-y-6"
    >
      {/* Workspace panel */}
      <div className="glass-panel rounded-[28px] overflow-hidden">
        <div className="border-b border-white/10 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Lapis Kerja</p>
              <h3 className="text-[1.2rem] font-semibold tracking-[-0.015em] text-[#E5FFF5] sm:text-[1.35rem]">
                Upload, tanya, dan pilih gaya sitasi
              </h3>
              <p className="max-w-[58ch] text-[13px] leading-[1.7] text-[#DDF7F2]/62">
                Satu alur kerja: proses dokumen, ajukan pertanyaan, lalu tinjau jawaban beserta sumbernya.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:pt-1">
              <span className="pill-outline inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] tabular-meta">
                <span className={`h-1.5 w-1.5 rounded-full ${localHealth?.connected ? "bg-[#73D9C2] shadow-[0_0_0_3px_rgba(115,217,194,0.12)]" : "bg-amber-200 shadow-[0_0_0_3px_rgba(253,230,138,0.10)]"}`} />
                Backend {checking ? "..." : connectionLabel}
              </span>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                whileHover={{ y: -1 }}
                transition={SPRING}
                onClick={() => void refreshHealth()}
                className="pill-outline btn-sheen focus-ring rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1]"
              >
                <span>Cek koneksi</span>
              </motion.button>
            </div>
          </div>
        </div>

        <div className="space-y-6 px-4 py-5 sm:px-6 sm:py-6">
          {/* Upload + file info */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <label className="text-[13px] font-medium tracking-[0.01em] text-[#E5FFF5]">Dokumen PDF</label>
                <p className="mt-0.5 text-[11px] text-[#DDF7F2]/52">Unggah satu dokumen untuk dianalisis dalam sesi ini.</p>
              </div>
              <span className="text-[11px] font-normal text-[#DDF7F2]/55 tabular-meta">Maks. 10 MB</span>
            </div>

            <motion.div
              onDrop={onDropFile}
              onDragOver={onDragOverZone}
              onDragEnter={onDragOverZone}
              onDragLeave={onDragLeaveZone}
              animate={isDragOver ? { scale: 1.015 } : { scale: 1 }}
              transition={SPRING}
              className={`relative rounded-2xl border px-3.5 py-3.5 sm:px-4 transition-colors duration-200 ${
                isDragOver
                  ? "border-[#73D9C2]/70 bg-[#16A6B6]/[0.10] shadow-[0_0_0_1px_rgba(115,217,194,0.35),0_0_40px_rgba(22,166,182,0.18),inset_0_1px_0_rgba(255,255,255,0.16)]"
                  : "border-white/12 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(229,255,245,0.015))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              }`}
            >
              {isDragOver ? (
                <div className="pointer-events-none absolute inset-0 rounded-2xl bg-[radial-gradient(500px_180px_at_50%_0%,rgba(115,217,194,0.20),transparent_70%)]" />
              ) : null}
              <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => onPickFile(e.target.files?.[0] || null)}
                />
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  whileHover={{ y: -1 }}
                  transition={SPRING}
                  onClick={() => fileInputRef.current?.click()}
                  className="pill-outline btn-sheen focus-ring inline-flex items-center gap-2 self-start rounded-full px-4 py-2.5 text-sm font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1]"
                >
                  <FileUp className="h-4 w-4 text-[#73D9C2]" />
                  <span>{selectedFile ? "Ganti PDF" : "Pilih PDF"}</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  whileHover={!selectedFile || ingesting ? undefined : { y: -1, boxShadow: "0 10px 28px rgba(22,166,182,0.28), inset 0 1px 0 rgba(255,255,255,0.45)" }}
                  transition={SPRING}
                  onClick={() => void handleIngest()}
                  disabled={!selectedFile || ingesting}
                  className="btn-sheen focus-ring inline-flex items-center justify-center gap-2 self-start rounded-full border border-[#73D9C2]/45 border-t-white/35 bg-gradient-to-r from-[#16A6B6] to-[#73D9C2] px-5 py-2.5 text-sm font-semibold text-[#04233F] shadow-[0_8px_22px_rgba(22,166,182,0.22),inset_0_1px_0_rgba(255,255,255,0.42)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                >
                  {ingesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  <span>{ingesting ? "Memproses..." : "Proses Dokumen"}</span>
                </motion.button>

                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  {selectedFile && !uploadedName ? (
                    <span className="pill-outline inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5]">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#73D9C2]" />
                      <span className="truncate">{sanitizeDisplayName(selectedFile.name)}</span>
                    </span>
                  ) : null}
                  {uploadedName ? (
                    <>
                      <span className="pill-outline inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5]">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#73D9C2]" />
                        <span className="truncate">{uploadedName}</span>
                      </span>
                      <span className="inline-flex items-center rounded-full border border-[#73D9C2]/30 bg-[#16A6B6]/12 px-3 py-1.5 text-[11px] font-medium text-[#BFF7EA] tabular-meta shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                        {pageCount ?? 0} halaman
                      </span>
                    </>
                  ) : !selectedFile ? (
                    <p className="text-[12px] text-[#DDF7F2]/45">
                      {isDragOver ? "Lepaskan PDF untuk memilih." : "Tarik & lepas PDF ke area ini, atau pilih manual."}
                    </p>
                  ) : null}
                </div>
              </div>
            </motion.div>

            <AnimatePresence mode="wait">
              {ingestError ? (
                <motion.div
                  key="ingest-err"
                  initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: 6, filter: "blur(2px)" }}
                  transition={SPRING_SOFT}
                  className="flex items-start gap-2.5 rounded-2xl border border-amber-200/20 bg-amber-200/[0.08] px-3.5 py-3 text-[12px] leading-[1.7] text-amber-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-100/90" />
                  <span>{ingestError}</span>
                </motion.div>
              ) : ingestOk ? (
                <motion.div
                  key="ingest-ok"
                  initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: 6, filter: "blur(2px)" }}
                  transition={SPRING_SOFT}
                  className="rounded-2xl border border-[#73D9C2]/22 bg-[#16A6B6]/[0.09] px-3.5 py-3 text-[12px] leading-[1.7] font-normal text-[#D9F8F2] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                >
                  {ingestOk}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="h-px bg-gradient-to-r from-transparent via-white/12 to-transparent" />
          {/* Citation style selector */}
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-[13px] font-medium tracking-[0.01em] text-[#E5FFF5]">Gaya sitasi</span>
                <div className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-[#071A3D]/25 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  {STYLE_OPTIONS.map((opt) => {
                    const active = activeStyle === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => applyStyle(opt.value)}
                        className="focus-ring relative rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors duration-150"
                        aria-pressed={active}
                      >
                        {active ? (
                          <motion.span
                            layoutId="citation-style-pill"
                            className="absolute inset-0 rounded-full border border-[#73D9C2]/40 border-t-white/25 bg-[linear-gradient(180deg,rgba(115,217,194,0.28),rgba(22,166,182,0.22))] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_6px_16px_rgba(22,166,182,0.18)]"
                            transition={SPRING}
                          />
                        ) : null}
                        <span className={`relative z-10 ${active ? "text-[#F2FFFB]" : "text-[#DDF7F2]/68 hover:text-[#E5FFF5]"}`}>
                          {opt.label}
                        </span>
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

          {/* Question input */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <label htmlFor="question-input" className="text-[13px] font-medium tracking-[0.01em] text-[#E5FFF5]">Pertanyaan</label>
                <p className="mt-0.5 text-[11px] text-[#DDF7F2]/50">Tulis instruksi atau pertanyaan spesifik tentang dokumen.</p>
              </div>
              <span className={`text-[11px] tabular-meta ${charCount > MAX_QUESTION_CHARS ? "text-amber-200" : "text-[#DDF7F2]/48"}`}>
                {charCount}/{MAX_QUESTION_CHARS}
              </span>
            </div>
            <div className="group rounded-2xl border border-white/14 border-t-white/20 bg-[linear-gradient(180deg,rgba(255,255,255,0.045),rgba(229,255,245,0.02))] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition-[border-color,box-shadow] duration-200 focus-within:border-[#73D9C2]/45 focus-within:shadow-[0_0_0_1px_rgba(115,217,194,0.18),0_0_28px_rgba(22,166,182,0.10),inset_0_1px_0_rgba(255,255,255,0.12)]">
              <textarea
                id="question-input"
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_QUESTION_CHARS + 200))}
                onKeyDown={onComposerKeyDown}
                rows={3}
                maxLength={MAX_QUESTION_CHARS + 200}
                placeholder={sessionId ? "Contoh: /human rangkum poin penting dokumen ini..." : "Unggah PDF dulu, lalu tulis pertanyaan di sini..."}
                className="min-h-[96px] w-full resize-y bg-transparent px-2.5 py-2.5 text-[14px] font-normal leading-[1.75] text-[#E5FFF5] placeholder:text-[#DDF7F2]/34 outline-none"
                disabled={sending}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-1.5 pt-2.5">
                <p className="text-[10px] font-normal tracking-[0.01em] text-[#DDF7F2]/48">
                  <span className="tabular-meta">Enter</span> untuk kirim <span className="mx-1 text-[#DDF7F2]/25">•</span> <span className="tabular-meta">Shift+Enter</span> baris baru
                </p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  whileHover={!canChat || charCount > MAX_QUESTION_CHARS ? undefined : { y: -1, boxShadow: "0 10px 28px rgba(22,166,182,0.28), inset 0 1px 0 rgba(255,255,255,0.45)" }}
                  transition={SPRING}
                  onClick={() => void handleSend()}
                  disabled={!canChat || charCount > MAX_QUESTION_CHARS}
                  className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-[#73D9C2]/45 border-t-white/35 bg-gradient-to-r from-[#16A6B6] to-[#73D9C2] px-4 py-2 text-sm font-semibold text-[#04233F] shadow-[0_8px_22px_rgba(22,166,182,0.20),inset_0_1px_0_rgba(255,255,255,0.42)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                  <span>{sending ? "Memproses" : "Kirim"}</span>
                </motion.button>
              </div>
            </div>
            {!sessionId ? (
              <p className="text-[11px] font-normal leading-[1.7] text-[#F7E7A1]/88">Unggah dan proses dokumen sebelum mengirim pertanyaan.</p>
            ) : null}
          </div>

          {/* Neutral cancel notice (kept near input for quick feedback) */}
          <AnimatePresence mode="wait">
            {cancelNotice && !sending ? (
              <motion.div
                key="cancel-notice"
                initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: 4, filter: "blur(2px)" }}
                transition={SPRING_SOFT}
                className="inline-flex w-fit items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-[#DDF7F2]/82 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#DDF7F2]/55" />
                <span>{cancelNotice}</span>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {/* Hasil Baca & Referensi */}
      {/* History panel */}
      <div className="glass-panel rounded-[28px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
          <div className="space-y-1">
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Riwayat Analisis</p>
            <p className="text-[13px] leading-[1.7] text-[#DDF7F2]/62">Simpan otomatis (maks 20). Klik item untuk buka hasil di pop-up.</p>
          </div>
          <div className="flex items-center gap-2">
            {history.length > 0 ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                whileHover={{ y: -1 }}
                transition={SPRING}
                onClick={() => {
                  const next = clearHistory();
                  setHistory(next);
                }}
                className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-rose-200/25 bg-rose-300/[0.08] px-3.5 py-2 text-[12px] font-medium text-rose-50 hover:bg-rose-300/[0.14]"
              >
                <Trash2 className="h-4 w-4" />
                <span>Hapus Semua</span>
              </motion.button>
            ) : null}
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              whileHover={{ y: -1 }}
              transition={SPRING}
              onClick={() => setShowHistory((v) => !v)}
              className="btn-sheen focus-ring inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.05] px-3.5 py-2 text-[12px] font-medium text-[#E5FFF5] hover:bg-white/[0.10]"
            >
              <History className="h-4 w-4 text-[#73D9C2]" />
              <span>{showHistory ? "Sembunyikan" : "Tampilkan"}</span>
            </motion.button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showHistory ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="px-4 py-4 sm:px-6"
            >
              {history.length === 0 ? (
                <p className="text-[13px] text-[#DDF7F2]/60">Belum ada riwayat. Jalankan analisis untuk menyimpannya otomatis.</p>
              ) : (
                <div className="space-y-2">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="flex flex-col gap-3 rounded-2xl border border-white/12 bg-white/[0.03] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setModalData({
                            filename: h.filename,
                            timestamp: h.timestamp,
                            text: h.resultText,
                            citationStyle: h.citationStyle,
                            sources: [],
                          });
                          setModalOpen(true);
                        }}
                        className="focus-ring text-left"
                      >
                        <p className="text-sm font-medium text-[#E5FFF5]">{h.filename}</p>
                        <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#DDF7F2]/70">{h.question || "(tanpa pertanyaan)"}</p>
                        <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[#DDF7F2]/55 tabular-meta">
                          <Clock3 className="h-3.5 w-3.5" />
                          {new Date(h.timestamp).toLocaleString("id-ID")}
                        </p>
                      </button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        whileHover={{ y: -1 }}
                        transition={SPRING}
                        onClick={() => setHistory(removeHistoryItem(h.id))}
                        className="focus-ring inline-flex w-fit items-center gap-2 rounded-full border border-rose-200/25 bg-rose-300/[0.08] px-3 py-1.5 text-[11px] font-medium text-rose-50 hover:bg-rose-300/[0.14]"
                      >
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

      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#73D9C2] uppercase tabular-meta">Hasil Baca & Referensi</p>
            <p className="text-[13px] leading-[1.7] font-normal text-[#DDF7F2]/62">Jawaban bersitasi dan sumber kutipan ditampilkan terpisah agar mudah dicek.</p>
          </div>
          {messages.length > 0 ? (
            <span className="pill-outline rounded-full px-3 py-1 text-[10px] font-medium text-[#DDF7F2]/78 tabular-meta">
              {messages.filter((m) => m.role === "assistant").length} respons
            </span>
          ) : null}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {sending ? (
            <motion.div
              key="processing-placeholder"
              initial={{ opacity: 0, y: 10, scale: 0.99, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: 6, scale: 0.99, filter: "blur(2px)" }}
              transition={SPRING_SOFT}
              className="rounded-[24px] border border-[#16A6B6]/22 border-t-white/20 bg-[linear-gradient(180deg,rgba(255,255,255,0.04),rgba(7,26,61,0.45))] px-4 py-4 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_12px_30px_rgba(3,10,28,0.18)] sm:px-5"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-start gap-3.5">
                {/* Breathing glow orb */}
                <div className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center">
                  <motion.span
                    className="absolute inset-0 rounded-full bg-[#16A6B6]/25 blur-md"
                    animate={{ scale: [1, 1.35, 1], opacity: [0.4, 0.9, 0.4] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.span
                    className="absolute inset-[6px] rounded-full bg-gradient-to-br from-[#16A6B6]/80 to-[#73D9C2]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]"
                    animate={{ scale: [0.96, 1.05, 0.96], opacity: [0.85, 1, 0.85] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <span className="relative h-2 w-2 rounded-full bg-[#E5FFF5]/92 shadow-[0_0_12px_rgba(229,255,245,0.95)]" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium tracking-[-0.01em] text-[#E5FFF5]">Memproses dokumen</p>
                    {uploadedName ? (
                      <span className="inline-flex max-w-[240px] items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-medium text-[#DDF7F2]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                        <FileText className="h-3 w-3 shrink-0 text-[#73D9C2]" />
                        <span className="truncate">{uploadedName}</span>
                      </span>
                    ) : null}
                    <span className="inline-flex items-center rounded-full border border-[#73D9C2]/28 bg-[#73D9C2]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#BFF7EA] tabular-meta">
                      {activeStyle === "default" ? "default" : `/${activeStyle}`}
                    </span>
                  </div>

                  <div className="mt-1.5 min-h-[20px]">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.p
                        key={`ph-${statusText}`}
                        initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        exit={{ opacity: 0, y: -6, filter: "blur(3px)" }}
                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className="text-[12px] leading-[1.7] font-normal text-[#DDF7F2]/70"
                      >
                        {statusText || "Menyiapkan..."}
                      </motion.p>
                    </AnimatePresence>
                  </div>

                  {/* Shimmer progress bar */}
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-[#E5FFF5]/10 shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]">
                    <motion.div
                      className="h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-[#73D9C2]/85 to-transparent"
                      animate={{ x: ["-120%", "320%"] }}
                      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                    />
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  whileHover={{ y: -1 }}
                  transition={SPRING}
                  onClick={handleCancel}
                  className="focus-ring inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-rose-200/28 bg-rose-300/[0.08] px-3.5 py-2 text-[11px] font-medium text-rose-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:bg-rose-300/[0.14] hover:border-rose-200/40"
                  aria-label="Batalkan pemrosesan"
                  title="Batalkan pemrosesan"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Batal</span>
                </motion.button>
              </div>
            </motion.div>
          ) : messages.length === 0 ? (
            <motion.div
              key="empty-state"
              initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: 4, filter: "blur(2px)" }}
              transition={SPRING_SOFT}
              className="rounded-[24px] border border-white/12 border-t-white/20 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(7,26,61,0.32))] px-6 py-10 text-center backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
            >
              <p className="text-sm font-medium tracking-[-0.01em] text-[#E5FFF5]">Belum ada hasil.</p>
              <p className="mx-auto mt-2 max-w-[42ch] text-[13px] font-normal leading-[1.75] text-[#DDF7F2]/60">
                Hasil sintesis dan kartu sumber akan muncul di sini.
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="results-list"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={SPRING_SOFT}
              className="space-y-4"
            >
              <AnimatePresence initial={false}>
                {messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={SPRING_SOFT}
                    className={msg.role === "user" ? "flex justify-end" : "flex justify-start"}
                  >
                    {msg.role === "user" ? (
                      <div className="max-w-[92%] rounded-2xl rounded-br-md border border-[#73D9C2]/22 border-t-white/15 bg-[linear-gradient(180deg,rgba(22,166,182,0.16),rgba(22,166,182,0.10))] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_8px_20px_rgba(3,10,28,0.12)] sm:max-w-[78%]">
                        <div className="mb-2 flex items-center gap-2 text-[10px] font-medium text-[#BFF7EA]/85">
                          <span className="tracking-[0.02em]">Anda</span>
                          {msg.citationStyle && msg.citationStyle !== "default" ? (
                            <span className="rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[#E5FFF5] tabular-meta">/{msg.citationStyle}</span>
                          ) : null}
                        </div>
                        <p className="whitespace-pre-wrap text-[14px] font-normal leading-[1.75] text-[#E5FFF5] max-w-[66ch]">{msg.text}</p>
                      </div>
                    ) : (
                      <div className="w-full">
                        <StructuredResponseCard
                          text={msg.text}
                          isStreaming={msg.isStreaming}
                          citationStyle={msg.citationStyle}
                          sources={msg.sources}
                          error={msg.error}
                        />
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              <div ref={resultEndRef} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ResultModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        filename={modalData?.filename}
        timestamp={modalData?.timestamp ?? null}
        text={modalData?.text || ""}
        citationStyle={modalData?.citationStyle}
        sources={modalData?.sources || []}
        error={modalData?.error}
      />
    </motion.section>
  );
}
