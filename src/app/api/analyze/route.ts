import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "analyze",
    message: "Analyze endpoint is available.",
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    return NextResponse.json(
      {
        status: "ok",
        service: "analyze",
        received: typeof body === "object" && body !== null,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { status: "error", error: "Invalid request body." },
      { status: 400 }
    );
  }
}
