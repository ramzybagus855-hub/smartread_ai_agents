import { NextRequest, NextResponse } from "next/server";
import {
  IngestProgressEvent,
  runIngestionPipeline,
} from "@/lib/langflow-client";
import {
  SMARTREAD_DEFAULTS,
  SMARTREAD_VALID_EXTENSIONS,
} from "@/lib/langflow-config";

export const dynamic = "force-dynamic";

function formatSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: NextRequest) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Request harus berupa multipart/form-data." },
      { status: 400 }
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "File dokumen wajib dipilih." },
      { status: 400 }
    );
  }

  const ext = fileEntry.name.split(".").pop()?.toLowerCase() ?? "";
  if (
    !ext ||
    !(SMARTREAD_VALID_EXTENSIONS as readonly string[]).includes(ext)
  ) {
    return NextResponse.json(
      {
        error: `Ekstensi file '.${ext || "?"}' tidak didukung oleh komponen Read File SmartRead.`,
      },
      { status: 400 }
    );
  }

  const rawChunkSize = Number(formData.get("chunkSize"));
  const rawChunkOverlap = Number(formData.get("chunkOverlap"));
  const chunkSize =
    Number.isFinite(rawChunkSize) && rawChunkSize >= 100
      ? rawChunkSize
      : SMARTREAD_DEFAULTS.chunkSize;
  const chunkOverlap =
    Number.isFinite(rawChunkOverlap) && rawChunkOverlap >= 0
      ? Math.min(rawChunkOverlap, chunkSize - 1)
      : SMARTREAD_DEFAULTS.chunkOverlap;
  const advancedMode = formData.get("advancedMode") === "true";
  const collectionName =
    (typeof formData.get("collectionName") === "string"
      ? (formData.get("collectionName") as string).trim()
      : "") || SMARTREAD_DEFAULTS.astraCollection;

  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: IngestProgressEvent) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(formatSseEvent("progress", payload))
          );
        } catch {
          closed = true;
        }
      };

      try {
        const result = await runIngestionPipeline(
          fileEntry,
          { chunkSize, chunkOverlap, advancedMode, collectionName },
          send
        );
        send({
          stage: "done",
          label: `Dokumen "${fileEntry.name}" berhasil disimpan ke Astra DB (${collectionName})`,
          detail: result.filePath,
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat ingesti dokumen.";
        send({
          stage: "error",
          label: "Ingesti gagal",
          detail: message,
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
