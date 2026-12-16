"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Navbar } from "@/components/Navbar";
import { SmartReadPlayground } from "@/components/SmartReadPlayground";
import { Footer } from "@/components/Footer";
import { checkBackendHealth, getApiBaseUrl, type BackendHealthStatus } from "@/lib/backend-client";

export default function HomePage() {
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const apiBaseUrl = getApiBaseUrl();

  const refreshHealth = useCallback(async () => {
    setCheckingHealth(true);
    const result = await checkBackendHealth(apiBaseUrl);
    setHealth(result);
    setCheckingHealth(false);
  }, [apiBaseUrl]);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        health={health}
        checkingHealth={checkingHealth}
        onRefreshHealth={() => void refreshHealth()}
        apiBaseUrl={apiBaseUrl}
      />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-8 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="mb-5 sm:mb-6"
          >
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#BFECE5]/90 uppercase">
              Workspace Dokumen
            </p>
            <h2 className="mt-2 text-[1.65rem] font-semibold tracking-tight text-[#E5FFF5] sm:text-3xl">
              Baca, tanya, dan sitasi dalam satu tempat
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#DDF7F2]/78 font-normal">
              Unggah PDF, pilih gaya sitasi, lalu dapatkan jawaban bersumber yang mudah dicek.
            </p>
          </motion.div>

          <SmartReadPlayground health={health} apiBaseUrl={apiBaseUrl} />
        </div>
      </main>
      <Footer apiBaseUrl={apiBaseUrl} />
    </div>
  );
}
