"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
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

const STYLE_OPTIONS: Array<{ value: CitationStyle; label: string; prefix: string }> = [
  { value: "default", label: "Default", prefix: "" },
  { value: "human", label: "/human", prefix: "/human " },
  { value: "natural", label: "/natural", prefix: "/natural " },
];

const MAX_QUESTION_CHARS = 2000;
const MAX_PDF_BYTES = 10 * 1024 * 1024;

const PROCESSING_STAGES = [
  "Membaca struktur dokumen...",
  "Mengekstrak poin & referensi...",
  "Menyusun ringkasan cerdas...",
] as const;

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

  const [citationStyle, setCitationStyle] = useState<CitationStyle>("default");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [cancelNotice, setCancelNotice] = useState("");

  const resultEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => { setLocalHealth(health); }, [health]);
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
          setMessages((prev) => [
            ...prev,
            {
              id: uid("a"),
              role: "assistant",
              text: finalText,
              isStreaming: false,
              citationStyle: finalStyle,
              sources: finalSources,
            },
          ]);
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

  const connectionLabel = localHealth?.connected ? "Online" : "Offline";
  const charCount = input.length;

  return (
    <motion.section
      id="workspace"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: "easeOut", delay: 0.05 }}
      className="space-y-5"
    >
      {/* Lapis 2: Satu Wadah Kerja Terpadu */}
      <div className="rounded-3xl border border-[#E5FFF5]/25 bg-[#071A3D]/80 backdrop-blur-md shadow-[0_16px_50px_rgba(3,10,28,0.28)]">
        <div className="border-b border-[#E5FFF5]/10 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-medium tracking-[0.14em] text-[#73D9C2] uppercase">Lapis Kerja</p>
              <h3 className="mt-1 text-lg font-semibold text-[#E5FFF5]">Upload, tanya, dan pilih gaya sitasi</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="pill-outline inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5]">
                <span className={`h-1.5 w-1.5 rounded-full ${localHealth?.connected ? "bg-[#73D9C2]" : "bg-amber-200"}`} />
                Backend {checking ? "..." : connectionLabel}
              </span>
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => void refreshHealth()}
                className="pill-outline focus-ring rounded-full px-3 py-1.5 text-[11px] font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1]"
              >
                Cek koneksi
              </motion.button>
            </div>
          </div>
        </div>

        <div className="space-y-5 px-4 py-5 sm:px-6">
          {/* Upload + file info */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-medium text-[#E5FFF5]">Dokumen PDF</label>
              <span className="text-[11px] font-normal text-[#DDF7F2]/60">Maks. 10 MB</span>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => onPickFile(e.target.files?.[0] || null)}
              />
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => fileInputRef.current?.click()}
                className="pill-outline focus-ring inline-flex items-center gap-2 self-start rounded-full px-4 py-2.5 text-sm font-medium text-[#E5FFF5] hover:bg-[#E5FFF5]/[0.1]"
              >
                <FileUp className="h-4 w-4 text-[#73D9C2]" />
                <span>{selectedFile ? "Ganti PDF" : "Pilih PDF"}</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => void handleIngest()}
                disabled={!selectedFile || ingesting}
                className="focus-ring inline-flex items-center justify-center gap-2 self-start rounded-full border border-[#73D9C2]/40 bg-gradient-to-r from-[#16A6B6] to-[#73D9C2] px-5 py-2.5 text-sm font-medium text-[#04233F] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {ingesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>{ingesting ? "Memproses..." : "Proses Dokumen"}</span>
              </motion.button>

              <div className="flex flex-wrap items-center gap-2 min-w-0">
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
                    <span className="inline-flex items-center rounded-full border border-[#73D9C2]/35 bg-[#16A6B6]/15 px-3 py-1.5 text-[11px] font-medium text-[#BFF7EA]">
                      {pageCount ?? 0} halaman
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            <AnimatePresence mode="wait">
              {ingestError ? (
                <motion.div
                  key="ingest-err"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="flex items-start gap-2 rounded-2xl border border-amber-200/25 bg-amber-200/10 px-3 py-2.5 text-[12px] text-amber-50"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{ingestError}</span>
                </motion.div>
              ) : ingestOk ? (
                <motion.div
                  key="ingest-ok"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  className="rounded-2xl border border-[#73D9C2]/25 bg-[#16A6B6]/10 px-3 py-2.5 text-[12px] font-normal text-[#D9F8F2]"
                >
                  {ingestOk}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <div className="h-px bg-[#E5FFF5]/10" />

          {/* Citation style selector */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-sm font-medium text-[#E5FFF5]">Gaya Sitasi:</span>
              <div className="pill-outline inline-flex items-center gap-1 rounded-full p-1">
                {STYLE_OPTIONS.map((opt) => {
                  const active = activeStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => applyStyle(opt.value)}
                      className="focus-ring relative rounded-full px-3.5 py-1.5 text-[12px] font-medium transition-colors"
                      aria-pressed={active}
                    >
                      {active ? (
                        <motion.span
                          layoutId="citation-style-pill"
                          className="absolute inset-0 rounded-full border border-[#73D9C2]/45 bg-[#16A6B6]/35"
                          transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.6 }}
                        />
                      ) : null}
                      <span className={`relative z-10 ${active ? "text-[#E5FFF5]" : "text-[#DDF7F2]/75 hover:text-[#E5FFF5]"}`}>
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] font-normal text-[#DDF7F2]/60">
                {activeStyle === "human"
                  ? "Hangat, jelas, mudah dipahami."
                  : activeStyle === "natural"
                  ? "Mengalir, lugas, profesional."
                  : "Ringkas dan terstruktur."}
              </span>
            </div>
          </div>

          {/* Question input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="question-input" className="text-sm font-medium text-[#E5FFF5]">Pertanyaan</label>
              <span className={`text-[11px] ${charCount > MAX_QUESTION_CHARS ? "text-amber-200" : "text-[#DDF7F2]/55"}`}>
                {charCount}/{MAX_QUESTION_CHARS}
              </span>
            </div>
            <div className="rounded-2xl border border-[#E5FFF5]/20 bg-[#E5FFF5]/[0.04] p-2 focus-within:border-[#73D9C2]/45">
              <textarea
                id="question-input"
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_QUESTION_CHARS + 200))}
                onKeyDown={onComposerKeyDown}
                rows={3}
                maxLength={MAX_QUESTION_CHARS + 200}
                placeholder={sessionId ? "Contoh: /human rangkum poin penting dokumen ini..." : "Unggah PDF dulu, lalu tulis pertanyaan di sini..."}
                className="min-h-[84px] w-full resize-y bg-transparent px-2 py-2 text-sm font-normal leading-relaxed text-[#E5FFF5] placeholder:text-[#DDF7F2]/40 outline-none"
                disabled={sending}
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5FFF5]/10 px-1 pt-2">
                <p className="text-[10px] font-normal text-[#DDF7F2]/55">
                  Enter untuk kirim • Shift+Enter baris baru
                </p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => void handleSend()}
                  disabled={!canChat || charCount > MAX_QUESTION_CHARS}
                  className="focus-ring inline-flex items-center gap-2 rounded-full border border-[#73D9C2]/40 bg-gradient-to-r from-[#16A6B6] to-[#73D9C2] px-4 py-2 text-sm font-medium text-[#04233F] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
                  <span>{sending ? "Memproses" : "Kirim"}</span>
                </motion.button>
              </div>
            </div>
            {!sessionId ? (
              <p className="text-[11px] font-normal text-[#F7E7A1]/90">Unggah dan proses dokumen sebelum mengirim pertanyaan.</p>
            ) : null}
          </div>

          {/* Neutral cancel notice (kept near input for quick feedback) */}
          <AnimatePresence mode="wait">
            {cancelNotice && !sending ? (
              <motion.div
                key="cancel-notice"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E5FFF5]/15 bg-[#E5FFF5]/[0.05] px-3 py-1.5 text-[11px] font-medium text-[#DDF7F2]/85"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#DDF7F2]/60" />
                <span>{cancelNotice}</span>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {/* Lapis 3: Hasil Baca & Referensi */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium tracking-[0.14em] text-[#73D9C2] uppercase">Hasil Baca & Referensi</p>
            <p className="mt-1 text-sm font-normal text-[#DDF7F2]/72">Jawaban bersitasi dan sumber kutipan ditampilkan terpisah agar mudah dicek.</p>
          </div>
          {messages.length > 0 ? (
            <span className="pill-outline rounded-full px-3 py-1 text-[10px] font-medium text-[#DDF7F2]/80">{messages.filter(m=>m.role==="assistant").length} respons</span>
          ) : null}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {sending ? (
            <motion.div
              key="processing-placeholder"
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.985 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="rounded-3xl border border-[#16A6B6]/25 bg-[#071A3D]/45 px-4 py-4 backdrop-blur-md sm:px-5"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-center gap-3">
                {/* Breathing glow orb */}
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                  <motion.span
                    className="absolute inset-0 rounded-full bg-[#16A6B6]/25 blur-md"
                    animate={{ scale: [1, 1.35, 1], opacity: [0.4, 0.9, 0.4] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <motion.span
                    className="absolute inset-[6px] rounded-full bg-gradient-to-br from-[#16A6B6]/75 to-[#73D9C2]/75"
                    animate={{ scale: [0.96, 1.05, 0.96], opacity: [0.85, 1, 0.85] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                  />
                  <span className="relative h-2 w-2 rounded-full bg-[#E5FFF5]/90 shadow-[0_0_10px_rgba(229,255,245,0.9)]" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-[#E5FFF5]">Memproses dokumen</p>
                    {uploadedName ? (
                      <span className="inline-flex max-w-[240px] items-center gap-1.5 rounded-full border border-[#E5FFF5]/20 bg-[#E5FFF5]/[0.05] px-2.5 py-0.5 text-[10px] font-medium text-[#DDF7F2]/90">
                        <FileText className="h-3 w-3 shrink-0 text-[#73D9C2]" />
                        <span className="truncate">{uploadedName}</span>
                      </span>
                    ) : null}
                    <span className="inline-flex items-center rounded-full border border-[#73D9C2]/30 bg-[#73D9C2]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#BFF7EA]">
                      {activeStyle === "default" ? "default" : `/${activeStyle}`}
                    </span>
                  </div>

                  <div className="mt-1 min-h-[18px]">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.p
                        key={`ph-${statusText}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        className="text-[12px] font-normal text-[#DDF7F2]/75"
                      >
                        {statusText || "Menyiapkan..."}
                      </motion.p>
                    </AnimatePresence>
                  </div>

                  {/* Shimmer progress bar */}
                  <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[#E5FFF5]/10">
                    <motion.div
                      className="h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-[#73D9C2]/80 to-transparent"
                      animate={{ x: ["-120%", "320%"] }}
                      transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                    />
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={handleCancel}
                  className="focus-ring inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-rose-200/30 bg-rose-300/10 px-3.5 py-2 text-[11px] font-medium text-rose-50 transition-colors hover:bg-rose-300/15 hover:border-rose-200/45"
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
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="rounded-3xl border border-[#E5FFF5]/15 bg-[#071A3D]/35 px-5 py-8 text-center backdrop-blur-md"
            >
              <p className="text-sm font-medium text-[#E5FFF5]">Belum ada hasil.</p>
              <p className="mt-2 text-sm font-normal leading-relaxed text-[#DDF7F2]/68">
                Hasil sintesis dan kartu sumber akan muncul di sini.
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="results-list"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="space-y-4"
            >
              <AnimatePresence initial={false}>
                {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className={msg.role === "user" ? "flex justify-end" : "flex justify-start"}
              >
                {msg.role === "user" ? (
                  <div className="max-w-[92%] rounded-2xl rounded-br-md border border-[#73D9C2]/25 bg-[#16A6B6]/12 px-4 py-3 sm:max-w-[78%]">
                    <div className="mb-1.5 flex items-center gap-2 text-[10px] font-medium text-[#BFF7EA]/90">
                      <span>Anda</span>
                      {msg.citationStyle && msg.citationStyle !== "default" ? (
                        <span className="rounded-full border border-[#E5FFF5]/20 bg-[#E5FFF5]/[0.06] px-2 py-0.5 text-[#E5FFF5]">/{msg.citationStyle}</span>
                      ) : null}
                    </div>
                    <p className="whitespace-pre-wrap text-sm font-normal leading-relaxed text-[#E5FFF5]">{msg.text}</p>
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
    </motion.section>
  );
}
