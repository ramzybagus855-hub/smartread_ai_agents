import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const UPLOAD_URL =
  "https://generativelanguage.googleapis.com/upload/v1beta/files?upload_id=abc&upload_protocol=resumable";

function makeRequest(payload: Record<string, unknown>) {
  return new NextRequest("http://localhost:3000/api/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/upload action=upload_chunk", () => {
  it("relays a non-final chunk with offset and upload command", async () => {
    const chunk = Buffer.from("%PDF-1.7 isi potongan");
    const fetchMock = vi.fn(async () =>
      new Response(null, {
        status: 200,
        headers: { "x-goog-upload-status": "active", "x-goog-upload-size-received": String(chunk.length) },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        action: "upload_chunk",
        uploadUrl: UPLOAD_URL,
        offset: 0,
        totalSize: chunk.length * 2,
        chunkBase64: chunk.toString("base64"),
      })
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toMatchObject({ ok: true, received: chunk.length, nextOffset: chunk.length, isFinal: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(UPLOAD_URL);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload" });
    expect(Buffer.from(init.body as Uint8Array).equals(chunk)).toBe(true);
  });

  it("finalizes on the last chunk and returns the Gemini file info", async () => {
    const chunk = Buffer.from("%PDF-1.7 bagian akhir");
    const fetchMock = vi.fn(async () =>
      Response.json({
        file: {
          uri: "https://generativelanguage.googleapis.com/v1beta/files/abc",
          name: "files/abc",
          mimeType: "application/pdf",
          state: "ACTIVE",
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        action: "upload_chunk",
        uploadUrl: UPLOAD_URL,
        offset: chunk.length,
        totalSize: chunk.length * 2,
        chunkBase64: chunk.toString("base64"),
      })
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toMatchObject({
      ok: true,
      mode: "file_api",
      fileUri: "https://generativelanguage.googleapis.com/v1beta/files/abc",
      fileName: "files/abc",
      state: "ACTIVE",
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toMatchObject({
      "X-Goog-Upload-Offset": String(chunk.length),
      "X-Goog-Upload-Command": "upload, finalize",
    });
  });

  it("rejects non-Gemini upload URLs without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        action: "upload_chunk",
        uploadUrl: "https://evil.example.com/upload/files",
        offset: 0,
        totalSize: 10,
        chunkBase64: Buffer.from("x").toString("base64"),
      })
    );

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects chunks that exceed the total size or the 20 MB cap", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const overshoot = await POST(
      makeRequest({
        action: "upload_chunk",
        uploadUrl: UPLOAD_URL,
        offset: 8,
        totalSize: 10,
        chunkBase64: Buffer.from("12345").toString("base64"),
      })
    );
    expect(overshoot.status).toBe(400);

    const tooBig = await POST(
      makeRequest({
        action: "upload_chunk",
        uploadUrl: UPLOAD_URL,
        offset: 0,
        totalSize: 21 * 1024 * 1024,
        chunkBase64: Buffer.from("x").toString("base64"),
      })
    );
    expect(tooBig.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces Gemini rejection as a 502 with the chunk offset", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("invalid upload id", { status: 400 }))
    );

    const res = await POST(
      makeRequest({
        action: "upload_chunk",
        uploadUrl: UPLOAD_URL,
        offset: 0,
        totalSize: 4,
        chunkBase64: Buffer.from("abcd").toString("base64"),
      })
    );

    expect(res.status).toBe(502);
    const data = await res.json();
    expect(String(data.error || data.message || "")).toContain("400");
  });
});
