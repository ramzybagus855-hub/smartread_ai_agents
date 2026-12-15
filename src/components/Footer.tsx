"use client";

import React from "react";
import { BookOpenCheck, KeyRound } from "lucide-react";
import { SMARTREAD_DEFAULTS } from "@/lib/langflow-config";

export function Footer() {
  return (
    <footer className="bg-[#00002A] py-12 text-xs text-[#D4E2EE]/75">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
        <div>
          <div className="flex items-center gap-2.5">
            <BookOpenCheck className="h-5 w-5 text-[#8CB0CC]" />
            <span className="text-sm font-bold text-[#EEF5FA]">
              SmartRead — {SMARTREAD_DEFAULTS.personaName}
            </span>
          </div>
          <p className="mt-2 max-w-md leading-relaxed">
            {SMARTREAD_DEFAULTS.tagline} Base rancangan website landing page dari
            Langflow{" "}
            <code className="font-mono text-[#8CB0CC]">
              {SMARTREAD_DEFAULTS.flowName}
            </code>{" "}
            (v{SMARTREAD_DEFAULTS.langflowVersion}).
          </p>
        </div>

        <div className="rounded-2xl border border-[#466B8B]/40 bg-[#0B1B3A]/90 p-4">
          <div className="flex items-center gap-2 font-semibold text-[#EEF5FA]">
            <KeyRound className="h-3.5 w-3.5 text-[#8CB0CC]" />
            <span>Global Variables Wajib di Langflow</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px]">
            <span className="rounded-md bg-[#1A3F75]/70 px-2 py-0.5 text-[#D4E2EE]">
              GOOGLE_API_KEY
            </span>
            <span className="rounded-md bg-[#1A3F75]/70 px-2 py-0.5 text-[#D4E2EE]">
              ASTRA_DB_API_ENDPOINT
            </span>
            <span className="rounded-md bg-[#1A3F75]/70 px-2 py-0.5 text-[#D4E2EE]">
              ASTRA_DB_APPLICATION_TOKEN
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
