"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { FlowHealthStatus } from "@/lib/langflow-client";
import { ArchitectureSection } from "@/components/ArchitectureSection";
import { FeaturesSection } from "@/components/FeaturesSection";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/HeroSection";
import { Navbar } from "@/components/Navbar";
import { SmartReadPlayground } from "@/components/SmartReadPlayground";

export default function HomePage() {
  const [health, setHealth] = useState<FlowHealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);

  const checkHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = (await res.json()) as FlowHealthStatus;
      setHealth(data);
    } catch {
      setHealth({
        connected: false,
        baseUrl: "http://127.0.0.1:7860",
        flowId: "039eef77-fb6e-4853-9f12-7307eed419ed",
        error: "Endpoint /api/health tidak merespons.",
      });
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        health={health}
        checkingHealth={checkingHealth}
        onRefreshHealth={() => void checkHealth()}
      />
      <main className="flex-1">
        <HeroSection />
        <SmartReadPlayground health={health} />
        <ArchitectureSection />
        <FeaturesSection />
      </main>
      <Footer />
    </div>
  );
}
