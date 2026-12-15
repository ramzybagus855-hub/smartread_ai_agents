"use client";

import React from "react";
import {
  ArrowRight,
  Bot,
  Calculator,
  Calendar,
  Cpu,
  Database,
  FileSearch,
  MessageSquare,
  Scissors,
} from "lucide-react";

const INGEST_NODES = [
  {
    id: "File-ZRMQe",
    title: "Read File",
    detail: "PDF, DOCX, TXT, MD, CSV, JSON + Docling opsional",
    icon: FileSearch,
  },
  {
    id: "SplitText-I2ANr",
    title: "Split Text",
    detail: "chunk_size: 1000 • chunk_overlap: 200",
    icon: Scissors,
  },
  {
    id: "Embeddings-T56eu",
    title: "Gemini Embeddings",
    detail: "models/gemini-embedding-001",
    icon: Cpu,
  },
  {
    id: "AstraDB-qQxnd",
    title: "Astra DB Vector",
    detail: "DB: pj_db • Collection: agent_002",
    icon: Database,
  },
];

const AGENT_NODES = [
  {
    id: "ChatInput-1MAL0",
    title: "Chat Input",
    detail: "Menangkap pertanyaan & session_id pengguna",
    icon: MessageSquare,
  },
  {
    id: "AstraDB-ygSRx",
    title: "Astra DB Tool",
    detail: "search_documents • Vector Search • k = 4",
    icon: Database,
  },
  {
    id: "GoogleGenAI-kNv3G",
    title: "Gemini 3.8 Flash",
    detail: "temperature: 0.1 • stream: true",
    icon: Cpu,
  },
  {
    id: "Agent-Ldo4b",
    title: "Asisten Baca Pintar",
    detail: "Memory 100 pesan • max_iterations: 15",
    icon: Bot,
  },
];

export function ArchitectureSection() {
  return (
    <section
      id="cara-kerja"
      className="border-b border-[#466B8B]/25 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full border border-[#466B8B]/60 bg-[#1A3F75]/45 px-3 py-1 text-xs font-semibold text-[#8CB0CC]">
            Arsitektur Dual-Flow Langflow 1.13.1
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#EEF5FA] sm:text-3xl">
            Bagaimana SmartRead Bekerja di Balik Layar
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#D4E2EE]/75">
            Dirancang langsung dari blueprint JSON{" "}
            <code className="font-mono text-[#8CB0CC]">SmartRead RAG</code>,
            memisahkan alur ingesti dokumen dan alur penalaran agent agar
            pencarian konteks tetap cepat dan akurat.
          </p>
        </div>

        <div className="mt-10 space-y-6">
          {/* Upper Flow */}
          <div className="rounded-3xl border border-[#466B8B]/45 bg-[#0B1B3A]/85 p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-[#1A3F75] px-2.5 py-1 font-mono text-xs font-bold text-[#8CB0CC]">
                  ALUR ATAS
                </span>
                <h3 className="text-base font-bold text-[#EEF5FA]">
                  Pipeline Ingesti &amp; Pengindeksan Dokumen
                </h3>
              </div>
              <span className="text-xs text-[#8CB0CC]">
                Berhenti pada node{" "}
                <code className="font-mono">AstraDB-qQxnd</code>
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              {INGEST_NODES.map((node, index) => {
                const Icon = node.icon;
                return (
                  <div key={node.id} className="relative flex items-stretch">
                    <div className="flex w-full flex-col justify-between rounded-2xl border border-[#466B8B]/45 bg-[#1A3F75]/35 p-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00002A]/70 text-[#8CB0CC]">
                            <Icon className="h-4 w-4" />
                          </div>
                          <span className="font-mono text-[10px] text-[#8CB0CC]/80">
                            {node.id}
                          </span>
                        </div>
                        <h4 className="mt-3 text-sm font-bold text-[#EEF5FA]">
                          {node.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[#D4E2EE]/75">
                          {node.detail}
                        </p>
                      </div>
                    </div>
                    {index < INGEST_NODES.length - 1 && (
                      <div className="hidden items-center px-1 text-[#8CB0CC]/60 md:flex">
                        <ArrowRight className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Lower Flow */}
          <div className="rounded-3xl border border-[#466B8B]/45 bg-gradient-to-br from-[#1A3F75]/45 to-[#0B1B3A]/95 p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-[#D4E2EE] px-2.5 py-1 font-mono text-xs font-bold text-[#00002A]">
                  ALUR BAWAH
                </span>
                <h3 className="text-base font-bold text-[#EEF5FA]">
                  Pipeline RAG Agent &amp; Memori Percakapan
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs text-[#D4E2EE]/80">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#466B8B]/60 bg-[#00002A]/50 px-2.5 py-0.5">
                  <Calendar className="h-3 w-3 text-[#8CB0CC]" />
                  Current Date
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#466B8B]/60 bg-[#00002A]/50 px-2.5 py-0.5">
                  <Calculator className="h-3 w-3 text-[#8CB0CC]" />
                  Calculator
                </span>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              {AGENT_NODES.map((node, index) => {
                const Icon = node.icon;
                return (
                  <div key={node.id} className="relative flex items-stretch">
                    <div className="flex w-full flex-col justify-between rounded-2xl border border-[#8CB0CC]/35 bg-[#00002A]/45 p-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A3F75] text-[#D4E2EE]">
                            <Icon className="h-4 w-4" />
                          </div>
                          <span className="font-mono text-[10px] text-[#8CB0CC]/80">
                            {node.id}
                          </span>
                        </div>
                        <h4 className="mt-3 text-sm font-bold text-[#EEF5FA]">
                          {node.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[#D4E2EE]/75">
                          {node.detail}
                        </p>
                      </div>
                    </div>
                    {index < AGENT_NODES.length - 1 && (
                      <div className="hidden items-center px-1 text-[#8CB0CC]/60 md:flex">
                        <ArrowRight className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
