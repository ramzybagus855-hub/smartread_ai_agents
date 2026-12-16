"use client";

import React from "react";

export function Footer({ apiBaseUrl }: { apiBaseUrl: string }) {
  return (
    <footer className="border-t border-[#E5FFF5]/10 py-5">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-[11px] text-[#DDF7F2]/62 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p className="font-normal">
          <span className="font-medium text-[#DDF7F2]/82">SmartRead</span> — Citation & Synthesis Workspace
        </p>
        <p className="font-normal break-all">
          API: <span className="font-mono text-[#BFF7EA]/75">{apiBaseUrl}</span>
        </p>
      </div>
    </footer>
  );
}
