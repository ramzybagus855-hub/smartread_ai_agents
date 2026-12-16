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
        <div className="mx-auto max-w-6xl px-4 pb-10 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28, mass: 0.8 }}
            className="mb-7 sm:mb-8"
          >
            <p className="text-[11px] font-medium tracking-[0.18em] text-[#BFECE5]/85 uppercase tabular-meta">
              Workspace Dokumen
            </p>
            <h2 className="mt-3 max-w-[18ch] text-[1.9rem] font-semibold leading-[1.08] tracking-[-0.025em] text-[#E5FFF5] sm:text-[2.5rem]">
              Baca, tanya, dan sitasi dalam satu tempat
            </h2>
            <p className="mt-3 max-w-[62ch] text-[15px] leading-[1.75] text-[#DDF7F2]/74 font-normal">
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
