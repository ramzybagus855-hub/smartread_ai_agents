import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  return NextResponse.json(
    {
      ok: true,
      status: "healthy",
      connected: hasKey,
      service: "smartread-api",
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      supported_citation_styles: ["default", "human", "natural"],
      timestamp: new Date().toISOString(),
      error: hasKey ? undefined : "GEMINI_API_KEY belum dikonfigurasi di server.",
    },
    { status: 200 }
  );
}
