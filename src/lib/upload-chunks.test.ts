import { describe, expect, it } from "vitest";
import { isAllowedGeminiUploadUrl, planUploadChunks, UPLOAD_CHUNK_BYTES } from "./upload-chunks";

describe("planUploadChunks", () => {
  it("splits a 5 MB file into full chunks plus a shorter final chunk", () => {
    const total = 5 * 1024 * 1024;
    const spans = planUploadChunks(total);

    expect(spans).toHaveLength(3);
    expect(spans[0]).toMatchObject({ offset: 0, length: UPLOAD_CHUNK_BYTES, isFinal: false });
    expect(spans[1]).toMatchObject({ offset: UPLOAD_CHUNK_BYTES, length: UPLOAD_CHUNK_BYTES, isFinal: false });
    expect(spans[2]).toMatchObject({
      offset: 2 * UPLOAD_CHUNK_BYTES,
      length: total - 2 * UPLOAD_CHUNK_BYTES,
      end: total,
      isFinal: true,
    });
  });

  it("marks the exact multiple's last chunk as final", () => {
    const spans = planUploadChunks(2 * UPLOAD_CHUNK_BYTES);
    expect(spans).toHaveLength(2);
    expect(spans[1]).toMatchObject({ offset: UPLOAD_CHUNK_BYTES, end: 2 * UPLOAD_CHUNK_BYTES, isFinal: true });
  });

  it("keeps spans contiguous and covering the whole file up to 20 MB", () => {
    const total = 20 * 1024 * 1024;
    const spans = planUploadChunks(total);
    expect(spans.length).toBe(10);
    expect(spans[0].offset).toBe(0);
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i].offset).toBe(spans[i - 1].end);
      expect(spans[i - 1].isFinal).toBe(false);
    }
    expect(spans[spans.length - 1].end).toBe(total);
    expect(spans[spans.length - 1].isFinal).toBe(true);
  });

  it("handles small and invalid sizes", () => {
    expect(planUploadChunks(1)).toEqual([{ offset: 0, length: 1, end: 1, isFinal: true }]);
    expect(planUploadChunks(0)).toEqual([]);
    expect(planUploadChunks(-5)).toEqual([]);
    expect(() => planUploadChunks(10, 0)).toThrow("Ukuran potongan tidak valid.");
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
  });
});
