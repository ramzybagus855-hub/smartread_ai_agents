import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const UPLOAD_URL =
  "https://generativelanguage.googleapis.com/upload/v1beta/files?upload_id=abc&upload_protocol=resumable";
const ORIGINAL_KEY = process.env.GEMINI_API_KEY;

function makeRawRequest(body: string, contentType = "application/json") {
  return new NextRequest("http://localhost:3000/api/upload", {
    method: "POST",
    headers: {
      "Content-Type": contentType,
      Origin: "http://localhost:3000",
    },
    body,
  });
}

function makeRequest(payload: Record<string, unknown>, extraHeaders: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000/api/upload", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  });
}

beforeEach(() => {
  process.env.GEMINI_API_KEY = "test-key";
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_KEY === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = ORIGINAL_KEY;
  }
});

describe("POST /api/upload action=start_resumable", () => {
  it("starts a resumable upload with api key header, origin, and granularity", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(null, {
        status: 200,
        headers: {
          "x-goog-upload-url": UPLOAD_URL,
          "x-goog-upload-chunk-granularity": "8388608",
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        action: "start_resumable",
        filename: "dokumen.pdf",
        mimeType: "application/pdf",
        size: 10 * 1024 * 1024,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toMatchObject({
      ok: true,
      mode: "resumable",
      uploadUrl: UPLOAD_URL,
      chunkGranularity: 8388608,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://generativelanguage.googleapis.com/upload/v1beta/files");
    expect(url).not.toContain("key=");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "x-goog-api-key": "test-key",
      Origin: "http://localhost:3000",
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(10 * 1024 * 1024),
      "X-Goog-Upload-Header-Content-Type": "application/pdf",
    });
    expect(JSON.parse(String(init.body))).toEqual({ file: { display_name: "dokumen.pdf" } });
  });

  it("falls back to the 8 MiB granularity when Gemini does not send one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 200, headers: { "x-goog-upload-url": UPLOAD_URL } }))
    );

    const res = await POST(
      makeRequest({
        action: "start_resumable",
        filename: "dokumen.pdf",
        mimeType: "application/pdf",
        size: 4 * 1024 * 1024,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.chunkGranularity).toBe(8 * 1024 * 1024);
  });

  it("rejects key-bearing Gemini upload URLs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(null, {
          status: 200,
          headers: { "x-goog-upload-url": `${UPLOAD_URL}&key=secret` },
        })
      )
    );

    const res = await POST(
      makeRequest({
        action: "start_resumable",
        filename: "dokumen.pdf",
        mimeType: "application/pdf",
        size: 4 * 1024 * 1024,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(JSON.stringify(data)).not.toContain("secret");
    expect(JSON.stringify(data)).not.toContain("key=");
  });

  it("rejects cross-origin start requests without calling Gemini", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest(
        {
          action: "start_resumable",
          filename: "dokumen.pdf",
          mimeType: "application/pdf",
          size: 4 * 1024 * 1024,
        },
        { Origin: "https://evil.example" }
      )
    );

    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized files before calling Gemini", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        action: "start_resumable",
        filename: "dokumen.pdf",
        mimeType: "application/pdf",
        size: 21 * 1024 * 1024,
      })
    );

    expect(res.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON without calling Gemini", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(makeRawRequest("{not-json"));

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects non-PDF names, MIME types, and invalid sizes", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    for (const payload of [
      { action: "start_resumable", filename: "foto.png", mimeType: "image/png", size: 4 * 1024 * 1024 },
      { action: "start_resumable", filename: "dokumen.pdf", mimeType: "text/plain", size: 4 * 1024 * 1024 },
      { action: "start_resumable", filename: "dokumen.pdf", mimeType: "application/pdf", size: 0 },
      { action: "start_resumable", filename: "dokumen.pdf", mimeType: "application/pdf", size: "besar" },
    ]) {
      const res = await POST(makeRequest(payload));
      expect(res.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects missing API key before calling Gemini", async () => {
    delete process.env.GEMINI_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        action: "start_resumable",
        filename: "dokumen.pdf",
        mimeType: "application/pdf",
        size: 4 * 1024 * 1024,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toContain("GEMINI_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a clean 502 when Gemini rejects session start", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { message: "Invalid API key: AIzaTEST_SECRET_SHOULD_NOT_LEAK_1234567890" } },
          { status: 400 }
        )
      )
    );

    const res = await POST(
      makeRequest({
        action: "start_resumable",
        filename: "dokumen.pdf",
        mimeType: "application/pdf",
        size: 4 * 1024 * 1024,
      })
    );
    const data = await res.json();

    expect(res.status).toBe(502);
    expect(data.error).toContain("Gagal memulai upload Gemini (400)");
    expect(JSON.stringify(data)).not.toContain("AIzaTEST_SECRET");
  });
});

describe("POST /api/upload action=status validation", () => {
  it("rejects malformed Gemini file names before calling Gemini", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(makeRequest({ action: "status", fileName: "../secret" }));

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/upload legacy action=upload_chunk", () => {
  it("is no longer relayed to Gemini", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await POST(
      makeRequest({
        action: "upload_chunk",
        uploadUrl: UPLOAD_URL,
        offset: 0,
        totalSize: 4,
        chunkBase64: Buffer.from("abcd").toString("base64"),
      })
    );

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
