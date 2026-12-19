import { describe, expect, it } from "vitest";
import {
  alignUploadChunkBytes,
  isAllowedGeminiUploadUrl,
  planUploadChunks,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_CHUNK_GRANULARITY_BYTES,
} from "./upload-chunks";

const MiB = 1024 * 1024;

describe("alignUploadChunkBytes", () => {
  it("keeps chunk sizes aligned to the granularity", () => {
    expect(UPLOAD_CHUNK_BYTES).toBe(8 * MiB);
    expect(UPLOAD_CHUNK_GRANULARITY_BYTES).toBe(8 * MiB);
    expect(alignUploadChunkBytes(8 * MiB, 8 * MiB)).toBe(8 * MiB);
    expect(alignUploadChunkBytes(2 * MiB, 8 * MiB)).toBe(8 * MiB);
    expect(alignUploadChunkBytes(8 * MiB, 16 * MiB)).toBe(16 * MiB);
  });

  it("rejects invalid chunk sizes and granularity", () => {
    expect(() => alignUploadChunkBytes(0, 8 * MiB)).toThrow("Ukuran potongan tidak valid.");
    expect(() => alignUploadChunkBytes(8 * MiB, 0)).toThrow("Granularitas potongan tidak valid.");
  });
});

describe("planUploadChunks", () => {
  it("splits a 10 MiB file into an 8 MiB chunk plus a shorter final chunk", () => {
    const total = 10 * MiB;
    const spans = planUploadChunks(total);

    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({ offset: 0, length: 8 * MiB, end: 8 * MiB, isFinal: false });
    expect(spans[1]).toMatchObject({ offset: 8 * MiB, length: 2 * MiB, end: total, isFinal: true });
  });

  it("uses a single final chunk when the file fits in one chunk", () => {
    const total = 4 * MiB;
    expect(planUploadChunks(total)).toEqual([
      { offset: 0, length: total, end: total, isFinal: true },
    ]);
  });

  it("marks the exact multiple's last chunk as final", () => {
    const spans = planUploadChunks(16 * MiB);
    expect(spans).toHaveLength(2);
    expect(spans[0]).toMatchObject({ offset: 0, length: 8 * MiB, isFinal: false });
    expect(spans[1]).toMatchObject({ offset: 8 * MiB, length: 8 * MiB, isFinal: true });
  });

  it("keeps non-final spans multiples of the granularity up to 20 MiB", () => {
    const total = 20 * MiB;
    const spans = planUploadChunks(total);
    expect(spans.map((span) => span.length)).toEqual([8 * MiB, 8 * MiB, 4 * MiB]);
    expect(spans[0].offset).toBe(0);
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i].offset).toBe(spans[i - 1].end);
      expect(spans[i - 1].isFinal).toBe(false);
      if (!spans[i - 1].isFinal) {
        expect(spans[i - 1].length % UPLOAD_CHUNK_GRANULARITY_BYTES).toBe(0);
      }
    }
    expect(spans[spans.length - 1].end).toBe(total);
    expect(spans[spans.length - 1].isFinal).toBe(true);
  });

  it("adapts a legacy 2 MiB chunk size to the 8 MiB granularity", () => {
    const spans = planUploadChunks(10 * MiB, 2 * MiB, 8 * MiB);
    expect(spans.map((span) => span.length)).toEqual([8 * MiB, 2 * MiB]);
  });

  it("handles small and invalid sizes", () => {
    expect(planUploadChunks(1)).toEqual([{ offset: 0, length: 1, end: 1, isFinal: true }]);
    expect(planUploadChunks(0)).toEqual([]);
    expect(planUploadChunks(-5)).toEqual([]);
    expect(() => planUploadChunks(10, 0)).toThrow("Ukuran potongan tidak valid.");
  });

  it("follows a larger granularity reported by Gemini", () => {
    const spans = planUploadChunks(20 * MiB, 8 * MiB, 16 * MiB);
    expect(spans.map((span) => span.length)).toEqual([16 * MiB, 4 * MiB]);
    expect(spans[0].length % (16 * MiB)).toBe(0);
    expect(spans[0].isFinal).toBe(false);
    expect(spans[1].isFinal).toBe(true);
  });
});

describe("isAllowedGeminiUploadUrl", () => {
  const valid = "https://generativelanguage.googleapis.com/upload/v1beta/files?upload_id=abc&upload_protocol=resumable";

  it("accepts Gemini resumable upload URLs", () => {
    expect(isAllowedGeminiUploadUrl(valid)).toBe(true);
    expect(isAllowedGeminiUploadUrl("https://generativelanguage.googleapis.com:443/upload/v1beta/files?upload_id=x")).toBe(
      true
    );
  });

  it("rejects other hosts, protocols, ports, credentials, and paths", () => {
    expect(isAllowedGeminiUploadUrl("")).toBe(false);
    expect(isAllowedGeminiUploadUrl("not a url")).toBe(false);
    expect(isAllowedGeminiUploadUrl("http://generativelanguage.googleapis.com/upload/v1beta/files")).toBe(false);
    expect(isAllowedGeminiUploadUrl("https://evil.example.com/upload/v1beta/files")).toBe(false);
    expect(isAllowedGeminiUploadUrl("https://generativelanguage.googleapis.com.evil.com/upload/v1beta/files")).toBe(false);
    expect(isAllowedGeminiUploadUrl("https://generativelanguage.googleapis.com:8443/upload/v1beta/files")).toBe(false);
    expect(isAllowedGeminiUploadUrl("https://user:pass@generativelanguage.googleapis.com/upload/v1beta/files")).toBe(false);
    expect(isAllowedGeminiUploadUrl("https://generativelanguage.googleapis.com/v1beta/models")).toBe(false);
    expect(isAllowedGeminiUploadUrl(`${valid}&key=secret`)).toBe(false);
    expect(isAllowedGeminiUploadUrl(`${valid}&api_key=secret`)).toBe(false);
  });
});
