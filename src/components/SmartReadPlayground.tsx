"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileText,
  Loader2,
  Play,
  RotateCcw,
  Send,
  Settings2,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import type {
  FlowHealthStatus,
  IngestProgressEvent,
} from "@/lib/langflow-client";
import {
  SMARTREAD_DEFAULTS,
  SMARTREAD_VALID_EXTENSIONS,
} from "@/lib/langflow-config";
import { StructuredResponseCard } from "./StructuredResponseCard";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  statusNote?: string;
  isStreaming?: boolean;
  isDemo?: boolean;
}

interface SmartReadPlaygroundProps {
  health: FlowHealthStatus | null;
}

const DEMO_SAMPLE_RESPONSE = `### 1. Inti Utama
Modul ini menjelaskan bagaimana **tata kelola demokrasi modern** beradaptasi terhadap transformasi digital dan partisipasi warga berbasis data. Keberhasilan kebijakan publik modern bergantung pada keseimbangan antara transparansi lembaga, literasi digital warga, dan mekanisme akuntabilitas yang terukur.

### 2. Poin Kunci
- Partisipasi publik melalui kanal konsultasi digital meningkatkan keterlibatan warga hingga **38%** dalam perumusan kebijakan daerah.
- Kerangka tata kelola modern bertumpu pada **3 pilar utama**: keterbukaan informasi publik, audit independen berkala, dan umpan balik warga secara real-time.
- Risiko utama di era digital meliputi polarisasi opini akibat algoritma media sosial serta ketimpangan akses informasi antarwilayah.
- Pengambilan keputusan berbasis bukti (*evidence-based policy*) terbukti menurunkan deviasi anggaran program hingga **22%**.

### 3. Penjelasan Singkat Istilah
- **Evidence-Based Policy**: Cara pemerintah membuat aturan berdasarkan data dan hasil riset nyata, bukan sekadar perkiraan.
- **Akuntabilitas Publik**: Kewajiban lembaga negara untuk menjelaskan dan mempertanggungjawabkan keputusan serta penggunaan anggaran kepada masyarakat.
- **Polarisasi Algoritmik**: Kondisi ketika sistem rekomendasi media sosial membuat kelompok masyarakat makin terbelah karena hanya melihat sudut pandang yang sama.`;

const QUICK_PROMPTS = [
  "Rangkum inti dokumen secara sistematis.",
  "Sebutkan poin-poin kunci beserta angka penting dalam dokumen.",
  "Jelaskan istilah teknis utama yang dibahas pada dokumen.",
];

const INGEST_STAGES: Array<{
  key: IngestProgressEvent["stage"];
  label: string;
}> = [
  { key: "upload", label: "Upload ke Langflow" },
  { key: "read", label: "Read File (File-ZRMQe)" },
  { key: "split", label: "Split Text (1000 / 200)" },
  { key: "ingest", label: "Simpan ke Astra DB" },
];

function createSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `smartread-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `smartread-${Date.now().toString(36)}`;
}

export function SmartReadPlayground({ health }: SmartReadPlaygroundProps) {
  // Upload & Ingestion state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [showAdvancedIngest, setShowAdvancedIngest] = useState(false);
  const [collectionName, setCollectionName] = useState<string>(
    SMARTREAD_DEFAULTS.astraCollection
  );
  const [chunkSize, setChunkSize] = useState<number>(
    SMARTREAD_DEFAULTS.chunkSize
  );
  const [chunkOverlap, setChunkOverlap] = useState<number>(
    SMARTREAD_DEFAULTS.chunkOverlap
  );
  const [advancedMode, setAdvancedMode] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [ingestStage, setIngestStage] = useState<
    IngestProgressEvent["stage"] | null
  >(null);
  const [ingestMessage, setIngestMessage] = useState<string>("");
  const [ingestError, setIngestError] = useState<string>("");
  const [ingestedFiles, setIngestedFiles] = useState<string[]>([]);

  // Chat state
  const [sessionId, setSessionId] = useState<string>("smartread-sesi-awal");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [activeStatus, setActiveStatus] = useState<string>("");

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSessionId(createSessionId());
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, activeStatus]);

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setIngestError("");
    setIngestMessage("");
    setIngestStage(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0] ?? null;
    handleFileChange(dropped);
  };

  const handleIngest = async () => {
    if (!selectedFile || ingesting) return;
    setIngesting(true);
    setIngestError("");
    setIngestStage("upload");
    setIngestMessage(`Memulai ingesti ${selectedFile.name}...`);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("collectionName", collectionName);
      formData.append("chunkSize", String(chunkSize));
      formData.append("chunkOverlap", String(chunkOverlap));
      formData.append("advancedMode", String(advancedMode));

      const res = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errJson.error || `HTTP ${res.status}`);
      }

      if (!res.body) {
        throw new Error("Server tidak mengembalikan stream progres.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";

        for (const chunk of chunks) {
          const dataLine = chunk
            .split("\n")
            .find((l) => l.startsWith("data:"));
          if (!dataLine) continue;
          const payload = JSON.parse(
            dataLine.slice(5).trim()
          ) as IngestProgressEvent;

          setIngestStage(payload.stage);
          setIngestMessage(payload.label);
          if (payload.stage === "error") {
            setIngestError(payload.detail || payload.label);
          } else if (payload.stage === "done") {
            setIngestedFiles((prev) =>
              prev.includes(selectedFile.name)
                ? prev
                : [selectedFile.name, ...prev]
            );
          }
        }
      }
    } catch (err) {
      setIngestStage("error");
      setIngestError(
        err instanceof Error ? err.message : "Gagal memproses ingesti file."
      );
    } finally {
      setIngesting(false);
    }
  };

  const sendMessage = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setInput("");
    setSending(true);
    setActiveStatus("Mengirim pertanyaan ke Agent...");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          sessionId,
        }),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errJson.error || `HTTP ${res.status}`);
      }

      if (!res.body) {
        throw new Error("Respons stream chat kosong.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const evtBlock of events) {
          const lines = evtBlock.split("\n");
          const eventLine = lines.find((l) => l.startsWith("event:"));
          const dataLine = lines.find((l) => l.startsWith("data:"));
          if (!dataLine) continue;

          const evtType = eventLine ? eventLine.slice(6).trim() : "message";
          const payload = JSON.parse(dataLine.slice(5).trim()) as Record<
            string,
            string
          >;

          if (evtType === "status" && payload.status) {
            setActiveStatus(payload.status);
          } else if (evtType === "token" && payload.chunk) {
            accumulated += payload.chunk;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: accumulated } : m
              )
            );
          } else if (evtType === "final") {
            const finalText = payload.text || accumulated;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, text: finalText, isStreaming: false }
                  : m
              )
            );
          } else if (evtType === "error") {
            throw new Error(
              payload.error || "Terjadi kesalahan saat memanggil Langflow."
            );
          }
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, isStreaming: false } : m
        )
      );
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server Langflow.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text: `**Koneksi Langflow Gagal**\n\n${errText}\n\nPastikan server Langflow berjalan dengan flow \`${SMARTREAD_DEFAULTS.flowName}\` dan Global Variables sudah terisi.`,
                isStreaming: false,
              }
            : m
        )
      );
    } finally {
      setSending(false);
      setActiveStatus("");
    }
  };

  const handleLoadDemo = () => {
    setMessages([
      {
        id: "demo-user",
        role: "user",
        text: "Tolong rangkum inti dokumen Modul Uji Coba RAG - Dinamika Demokrasi dan Tata Kelola Politik Modern.",
        isDemo: true,
      },
      {
        id: "demo-ai",
        role: "assistant",
        text: DEMO_SAMPLE_RESPONSE,
        isDemo: true,
      },
    ]);
  };

  const handleRequestAnalogy = (term: string) => {
    const prompt = `Berikan satu paragraf analogi sederhana untuk istilah "${term}" berdasarkan dokumen.`;
    if (health?.connected) {
      void sendMessage(prompt);
    } else {
      setMessages((prev) => [
        ...prev,
        { id: `demo-u-${Date.now()}`, role: "user", text: prompt, isDemo: true },
        {
          id: `demo-a-${Date.now() + 1}`,
          role: "assistant",
          isDemo: true,
          text: `Bayangkan **${term}** seperti buku kas bersama di sebuah rapat warga: setiap keputusan dan angka dicatat terbuka agar semua anggota dapat memeriksa kebenarannya sebelum disetujui. *(Mode pratinjau lokal — hubungkan Langflow untuk jawaban langsung dari dokumen Anda.)*`,
        },
      ]);
    }
  };

  const handleResetSession = () => {
    setMessages([]);
    setSessionId(createSessionId());
    setActiveStatus("");
  };

  const activeStageIdx = ingestStage
    ? INGEST_STAGES.findIndex((s) => s.key === ingestStage)
    : -1;

  return (
    <section
      id="playground"
      className="relative border-b border-[#466B8B]/25 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#466B8B]/60 bg-[#1A3F75]/45 px-3 py-1 text-xs font-semibold text-[#8CB0CC]">
              <Sparkles className="h-3.5 w-3.5" />
              Interactive SmartRead Workspace
            </span>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#EEF5FA] sm:text-3xl">
              Unggah Dokumen &amp; Tanya Asisten Baca Pintar
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-[#D4E2EE]/75">
              Alur atas mengindeks file Anda ke Astra DB (
              <code className="font-mono text-[#8CB0CC]">
                {SMARTREAD_DEFAULTS.astraDatabase}/
                {collectionName}
              </code>
              ). Alur bawah menjalankan RAG Agent dengan visualisasi otomatis
              3-bagian.
            </p>
          </div>

          <button
            type="button"
            onClick={handleLoadDemo}
            className="inline-flex items-center gap-2 self-start rounded-full border border-[#8CB0CC]/50 bg-[#1A3F75]/50 px-4 py-2 text-xs font-semibold text-[#D4E2EE] transition hover:border-[#D4E2EE] hover:bg-[#1A3F75]"
          >
            <Play className="h-3.5 w-3.5 text-[#8CB0CC]" />
            <span>Pratinjau Output 3-Bagian (Demo)</span>
          </button>
        </div>

        {/* Offline Helper Banner */}
        {health && !health.connected && (
          <div className="mb-6 flex flex-col justify-between gap-3 rounded-2xl border border-[#8CB0CC]/40 bg-[#1A3F75]/35 px-4 py-3.5 text-xs text-[#D4E2EE] sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8CB0CC]" />
              <div>
                <span className="font-semibold text-[#EEF5FA]">
                  Status Langflow ({health.baseUrl}):
                </span>{" "}
                {health.error ||
                  `Jalankan Langflow Desktop / server dengan flow ${health.flowId} untuk mengaktifkan ingesti & chat live.`}{" "}
                Anda tetap dapat mencoba tombol{" "}
                <span className="font-semibold text-[#EEF5FA]">
                  Pratinjau Output 3-Bagian
                </span>
                .
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* LEFT PANEL: Document Ingestion (Upper Flow) */}
          <div className="flex flex-col gap-5 lg:col-span-4">
            <div className="rounded-3xl border border-[#466B8B]/50 bg-gradient-to-b from-[#1A3F75]/55 to-[#0B1B3A]/95 p-5 shadow-xl shadow-[#00002A]/60">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#466B8B]/35 text-[#8CB0CC]">
                    <UploadCloud className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#EEF5FA]">
                      1. Ingesti Dokumen
                    </h3>
                    <p className="text-[11px] text-[#8CB0CC]">
                      Read File → Split Text → Astra DB
                    </p>
                  </div>
                </div>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    fileInputRef.current?.click();
                  }
                }}
                className="mt-4 cursor-pointer rounded-2xl border border-dashed border-[#8CB0CC]/50 bg-[#00002A]/45 p-5 text-center transition hover:border-[#D4E2EE] hover:bg-[#00002A]/65"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={SMARTREAD_VALID_EXTENSIONS.map((e) => `.${e}`).join(",")}
                  className="hidden"
                  onChange={(e) =>
                    handleFileChange(e.target.files?.[0] ?? null)
                  }
                />
                <FileText className="mx-auto h-8 w-8 text-[#8CB0CC]" />
                {selectedFile ? (
                  <div className="mt-2">
                    <p className="truncate text-xs font-semibold text-[#EEF5FA]">
                      {selectedFile.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8CB0CC]">
                      {(selectedFile.size / 1024).toFixed(1)} KB • Klik untuk
                      ganti file
                    </p>
                  </div>
                ) : (
                  <div className="mt-2">
                    <p className="text-xs font-semibold text-[#EEF5FA]">
                      Seret dokumen ke sini atau klik pilih file
                    </p>
                    <p className="mt-1 text-[11px] text-[#D4E2EE]/65">
                      Mendukung PDF, DOCX, TXT, MD, CSV, JSON, dll.
                    </p>
                  </div>
                )}
              </div>

              {/* Advanced Ingestion Parameters matching JSON */}
              <button
                type="button"
                onClick={() => setShowAdvancedIngest((v) => !v)}
                className="mt-3 flex w-full items-center justify-between rounded-xl border border-[#466B8B]/35 bg-[#0B1B3A]/70 px-3 py-2 text-xs font-medium text-[#D4E2EE]/85 transition hover:border-[#8CB0CC]/60"
              >
                <span className="flex items-center gap-1.5">
                  <Settings2 className="h-3.5 w-3.5 text-[#8CB0CC]" />
                  <span>Parameter Flow ({collectionName})</span>
                </span>
                {showAdvancedIngest ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showAdvancedIngest && (
                <div className="mt-2.5 space-y-3 rounded-2xl border border-[#466B8B]/35 bg-[#00002A]/50 p-3.5 text-xs">
                  <div>
                    <label className="block text-[11px] font-medium text-[#8CB0CC]">
                      Astra DB Collection
                    </label>
                    <select
                      value={collectionName}
                      onChange={(e) => setCollectionName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#466B8B]/60 bg-[#0B1B3A] px-2.5 py-1.5 text-xs text-[#EEF5FA] focus:border-[#8CB0CC] focus:outline-none"
                    >
                      {SMARTREAD_DEFAULTS.availableCollections.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[#8CB0CC]">
                        Chunk Size
                      </label>
                      <input
                        type="number"
                        min={200}
                        max={4000}
                        value={chunkSize}
                        onChange={(e) =>
                          setChunkSize(Number(e.target.value) || 1000)
                        }
                        className="mt-1 w-full rounded-lg border border-[#466B8B]/60 bg-[#0B1B3A] px-2.5 py-1.5 font-mono text-xs text-[#EEF5FA] focus:border-[#8CB0CC] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#8CB0CC]">
                        Chunk Overlap
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={chunkOverlap}
                        onChange={(e) =>
                          setChunkOverlap(Number(e.target.value) || 0)
                        }
                        className="mt-1 w-full rounded-lg border border-[#466B8B]/60 bg-[#0B1B3A] px-2.5 py-1.5 font-mono text-xs text-[#EEF5FA] focus:border-[#8CB0CC] focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#D4E2EE]/85">
                      Advanced Parser (Docling OCR)
                    </span>
                    <input
                      type="checkbox"
                      checked={advancedMode}
                      onChange={(e) => setAdvancedMode(e.target.checked)}
                      className="h-4 w-4 accent-[#8CB0CC]"
                    />
                  </label>
                </div>
              )}

              <button
                type="button"
                disabled={!selectedFile || ingesting}
                onClick={handleIngest}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4E2EE] px-4 py-2.5 text-xs font-bold text-[#00002A] transition hover:bg-[#EEF5FA] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {ingesting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Memproses Ingesti...</span>
                  </>
                ) : (
                  <>
                    <Database className="h-4 w-4" />
                    <span>Proses &amp; Simpan ke Astra DB</span>
                  </>
                )}
              </button>

              {/* Live 4-stage pipeline status */}
              {ingestStage && (
                <div className="mt-4 space-y-2 rounded-2xl border border-[#466B8B]/40 bg-[#00002A]/55 p-3">
                  {INGEST_STAGES.map((step, idx) => {
                    const isDone =
                      ingestStage === "done" ||
                      (activeStageIdx > idx && ingestStage !== "error");
                    const isCurrent =
                      ingestStage === step.key && ingestStage !== "done";

                    return (
                      <div
                        key={step.key}
                        className="flex items-center gap-2 text-xs"
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : isCurrent ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#8CB0CC]" />
                        ) : (
                          <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#466B8B]/60" />
                        )}
                        <span
                          className={
                            isDone || isCurrent
                              ? "font-medium text-[#EEF5FA]"
                              : "text-[#D4E2EE]/50"
                          }
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}

                  {ingestMessage && !ingestError && (
                    <p className="pt-1 text-[11px] text-[#8CB0CC]">
                      {ingestMessage}
                    </p>
                  )}
                  {ingestError && (
                    <p className="pt-1 text-[11px] text-amber-300">
                      {ingestError}
                    </p>
                  )}
                </div>
              )}

              {ingestedFiles.length > 0 && (
                <div className="mt-4 border-t border-[#466B8B]/30 pt-3">
                  <p className="text-[11px] font-semibold text-[#8CB0CC]">
                    Terindeks di Sesi Ini:
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {ingestedFiles.map((name) => (
                      <span
                        key={name}
                        className="rounded-full border border-[#466B8B]/50 bg-[#1A3F75]/50 px-2.5 py-0.5 text-[11px] text-[#EEF5FA]"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Session Info Card */}
            <div className="rounded-2xl border border-[#466B8B]/40 bg-[#0B1B3A]/85 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-[#8CB0CC]">
                    Memori Percakapan (n={SMARTREAD_DEFAULTS.memoryWindow})
                  </span>
                  <p className="mt-0.5 font-mono text-[11px] text-[#D4E2EE]/80">
                    {sessionId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetSession}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#466B8B]/60 bg-[#1A3F75]/45 px-2.5 py-1.5 text-[11px] font-semibold text-[#D4E2EE] transition hover:border-[#8CB0CC]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Sesi Baru</span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: Chat & 3-Part Structured Cards (Lower Flow) */}
          <div className="flex flex-col rounded-3xl border border-[#466B8B]/50 bg-[#0B1B3A]/90 shadow-xl shadow-[#00002A]/65 lg:col-span-8">
            {/* Chat Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#466B8B]/35 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-[#EEF5FA]">
                  2. Tanya Jawab Asisten Baca Pintar
                </h3>
                <p className="text-[11px] text-[#8CB0CC]">
                  Agent ({SMARTREAD_DEFAULTS.llmModel}) • Tool: Astra DB{" "}
                  <code className="font-mono">search_documents</code> (top{" "}
                  {SMARTREAD_DEFAULTS.topK})
                </p>
              </div>
              {activeStatus && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#8CB0CC]/45 bg-[#1A3F75]/60 px-3 py-1 text-[11px] font-medium text-[#EEF5FA]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#8CB0CC]" />
                  <span>{activeStatus}</span>
                </div>
              )}
            </div>

            {/* Messages Area */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5 min-h-[420px] max-h-[600px]">
              {messages.length === 0 ? (
                <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#8CB0CC]/35 bg-[#1A3F75]/55 text-[#8CB0CC]">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h4 className="mt-4 text-base font-bold text-[#EEF5FA]">
                    Siap Membaca &amp; Membedah Dokumen Anda
                  </h4>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#D4E2EE]/75">
                    Setiap pertanyaan akan otomatis memanggil pencarian vektor
                    Astra DB dan menyusun jawaban dalam 3 bagian: Inti Utama,
                    Poin Kunci, dan Penjelasan Singkat Istilah.
                  </p>
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendMessage(q)}
                        className="rounded-full border border-[#466B8B]/60 bg-[#1A3F75]/35 px-3.5 py-1.5 text-xs font-medium text-[#D4E2EE] transition hover:border-[#8CB0CC] hover:bg-[#1A3F75]/75"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#8CB0CC]/40 bg-gradient-to-br from-[#1A3F75] to-[#466B8B]/80 px-4 py-2.5 text-sm text-[#EEF5FA] shadow-md">
                        {msg.isDemo && (
                          <span className="mb-1 block text-[10px] font-semibold tracking-wide text-[#D4E2EE]/75 uppercase">
                            Contoh Pertanyaan
                          </span>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {msg.text}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="max-w-full">
                      <StructuredResponseCard
                        text={msg.text}
                        isStreaming={msg.isStreaming}
                        onRequestAnalogy={handleRequestAnalogy}
                      />
                    </div>
                  )
                )
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Composer */}
            <div className="border-t border-[#466B8B]/35 bg-[#00002A]/45 p-4">
              {messages.length > 0 && (
                <div className="mb-2.5 flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendMessage(q)}
                      className="rounded-full border border-[#466B8B]/45 bg-[#0B1B3A] px-2.5 py-1 text-[11px] text-[#8CB0CC] transition hover:border-[#8CB0CC] hover:text-[#EEF5FA] disabled:opacity-45"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="flex items-end gap-2.5"
              >
                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder="Tanyakan isi dokumen, rangkuman bab, angka, atau istilah teknis..."
                  className="flex-1 resize-none rounded-2xl border border-[#466B8B]/60 bg-[#0B1B3A] px-4 py-2.5 text-sm text-[#EEF5FA] placeholder-[#8CB0CC]/55 focus:border-[#8CB0CC] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D4E2EE] text-[#00002A] shadow-md transition hover:bg-[#EEF5FA] disabled:cursor-not-allowed disabled:opacity-45"
                  aria-label="Kirim pertanyaan"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
