import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadLargeFileResumable } from "./backend-client";

const MiB = 1024 * 1024;
const UPLOAD_URL =
  "https://generativelanguage.googleapis.com/upload/v1beta/files?upload_id=abc&upload_protocol=resumable";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("uploadLargeFileResumable", () => {
  it("uploads 8 MiB chunks directly to Gemini and finalizes the remainder", async () => {
    const totalSize = 10 * MiB;
    const file = new File([new Uint8Array(totalSize)], "besar.pdf", { type: "application/pdf" });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      if (url === "/api/upload") {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        expect(body.action).toBe("start_resumable");
        return Response.json({
          ok: true,
          mode: "resumable",
          uploadUrl: UPLOAD_URL,
          chunkGranularity: 8 * MiB,
          filename: "besar.pdf",
          mimeType: "application/pdf",
          size: totalSize,
        });
      }
      if (url === UPLOAD_URL) {
        const headers = init?.headers as Record<string, string>;
        if (headers["X-Goog-Upload-Command"].includes("finalize")) {
          return Response.json({
            file: {
              uri: "https://generativelanguage.googleapis.com/v1beta/files/abc",
              name: "files/abc",
              mimeType: "application/pdf",
              state: "ACTIVE",
            },
          });
        }
        return new Response(null, { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const progress: number[] = [];
    const result = await uploadLargeFileResumable({ file, onProgress: (pct) => progress.push(pct) });

    expect(result).toMatchObject({
      fileUri: "https://generativelanguage.googleapis.com/v1beta/files/abc",
      fileName: "files/abc",
      mimeType: "application/pdf",
      filename: "besar.pdf",
      size: totalSize,
    });
    expect(progress).toEqual([80, 100]);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>;
    expect(calls[0][0]).toBe("/api/upload");
    expect(calls[0][1].body).not.toContain("chunkBase64");

    expect(calls[1][0]).toBe(UPLOAD_URL);
    expect(calls[1][1].headers).toEqual({
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload",
    });
    expect((calls[1][1].body as Blob).size).toBe(8 * MiB);

    expect(calls[2][0]).toBe(UPLOAD_URL);
    expect(calls[2][1].headers).toEqual({
      "X-Goog-Upload-Offset": String(8 * MiB),
      "X-Goog-Upload-Command": "upload, finalize",
    });
    expect((calls[2][1].body as Blob).size).toBe(2 * MiB);
  });

  it("uploads a 4 MiB file as one final browser-direct chunk", async () => {
    const totalSize = 4 * MiB;
    const file = new File([new Uint8Array(totalSize)], "sedang.pdf", { type: "application/pdf" });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input);
      if (url === "/api/upload") {
        return Response.json({
          ok: true,
          mode: "resumable",
          uploadUrl: UPLOAD_URL,
          filename: "sedang.pdf",
          mimeType: "application/pdf",
          size: totalSize,
        });
      }
      if (url === UPLOAD_URL) {
        expect(init?.headers).toEqual({
          "X-Goog-Upload-Offset": "0",
          "X-Goog-Upload-Command": "upload, finalize",
        });
        expect((init?.body as Blob).size).toBe(totalSize);
        return Response.json({
          file: {
            uri: "https://generativelanguage.googleapis.com/v1beta/files/def",
            name: "files/def",
            mimeType: "application/pdf",
            state: "ACTIVE",
          },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const progress: number[] = [];
    const result = await uploadLargeFileResumable({ file, onProgress: (pct) => progress.push(pct) });

    expect(result.fileUri).toBe("https://generativelanguage.googleapis.com/v1beta/files/def");
    expect(progress).toEqual([100]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("surfaces the Gemini error message when a direct chunk is rejected", async () => {
    const totalSize = 4 * MiB;
    const file = new File([new Uint8Array(totalSize)], "rusak.pdf", { type: "application/pdf" });
    const fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url === "/api/upload") {
        return Response.json({
          ok: true,
          mode: "resumable",
          uploadUrl: UPLOAD_URL,
          chunkGranularity: 8 * MiB,
          filename: "rusak.pdf",
          mimeType: "application/pdf",
          size: totalSize,
        });
      }
      return Response.json(
        { error: { message: "The client sent 2097152 bytes, which is not a multiple of 8388608." } },
        { status: 400 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(uploadLargeFileResumable({ file })).rejects.toThrow(
      "Gemini menolak potongan upload (400). The client sent 2097152 bytes, which is not a multiple of 8388608."
    );
  });
});
