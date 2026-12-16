import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      status: "healthy",
      ok: true,
      service: "smartread-api",
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
