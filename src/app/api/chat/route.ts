import { NextRequest, NextResponse } from "next/server";
import { streamAgentChat } from "@/lib/langflow-client";

export const dynamic = "force-dynamic";

function formatSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: NextRequest) {
  let body: { message?: unknown; sessionId?: unknown };
  try {
    body = (await req.json()) as { message?: unknown; sessionId?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Body request harus berupa JSON valid." },
      { status: 400 }
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  const sessionId =
    typeof body.sessionId === "string" && body.sessionId.trim()
      ? body.sessionId.trim()
      : "smartread-default-session";

  if (!message) {
    return NextResponse.json(
      { error: "Pertanyaan tidak boleh kosong." },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      const push = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(formatSseEvent(event, data)));
        } catch {
          closed = true;
        }
      };

      try {
        await streamAgentChat(
          { message, sessionId },
          {
            onStatus: (status) => push("status", { status }),
            onToken: (chunk) => push("token", { chunk }),
            onFinal: (text) => push("final", { text }),
            onError: (error) => push("error", { error }),
          }
        );
      } catch (err) {
        push("error", {
          error:
            err instanceof Error
              ? err.message
              : "Gagal menghubungi Agent SmartRead.",
        });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
