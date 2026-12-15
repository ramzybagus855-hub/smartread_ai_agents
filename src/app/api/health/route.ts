import { NextResponse } from "next/server";
import { checkFlowHealth } from "@/lib/langflow-client";
import { SMARTREAD_DEFAULTS } from "@/lib/langflow-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const health = await checkFlowHealth();
  return NextResponse.json({
    ...health,
    defaults: {
      astraDatabase: SMARTREAD_DEFAULTS.astraDatabase,
      astraKeyspace: SMARTREAD_DEFAULTS.astraKeyspace,
      astraCollection: SMARTREAD_DEFAULTS.astraCollection,
      llmModel: SMARTREAD_DEFAULTS.llmModel,
      embeddingModel: SMARTREAD_DEFAULTS.embeddingModel,
      chunkSize: SMARTREAD_DEFAULTS.chunkSize,
      chunkOverlap: SMARTREAD_DEFAULTS.chunkOverlap,
    },
  });
}
