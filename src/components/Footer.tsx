"use client";

import React from "react";

export function Footer({ apiBaseUrl }: { apiBaseUrl: string }) {
  return (
    <footer className="border-t border-[#E5FFF5]/10 py-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-2.5 px-4 text-[11px] text-[#DDF7F2]/58 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p className="font-normal tracking-[0.01em]">
          <span className="font-medium text-[#DDF7F2]/82">SmartRead</span>
          <span className="mx-2 text-[#E5FFF5]/25">/</span>
          <span className="tabular-meta">Citation & Synthesis Workspace</span>
        </p>
        <p className="font-normal break-all tabular-meta">
          <span className="text-[#DDF7F2]/45">API</span>{" "}
          <span className="font-mono text-[#BFF7EA]/72">{apiBaseUrl}</span>
        </p>
      </div>
    </footer>
  );
}
