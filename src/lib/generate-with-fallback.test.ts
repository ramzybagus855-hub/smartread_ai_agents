import { describe, expect, it, vi } from "vitest";
import {
  GeminiFallbackError,
  GEMINI_FALLBACK_MODELS,
  generateWithFallback,
} from "./server-smartread";

function apiError(status: number, statusText: string, message: string) {
  return Object.assign(
    new Error(JSON.stringify({ error: { code: status, status: statusText, message } })),
    { status, name: "ApiError" }
  );
}

describe("generateWithFallback", () => {
  it.each([
    [503, "UNAVAILABLE"],
    [429, "RESOURCE_EXHAUSTED"],
    [404, "NOT_FOUND"],
  ])("berpindah ke model berikutnya pada status %i", async (status, statusText) => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValueOnce(apiError(status, statusText, "model sedang sibuk"))
      .mockResolvedValueOnce("oke");

    const out = await generateWithFallback(call, { delayMs: 0 });

    expect(out.modelUsed).toBe(GEMINI_FALLBACK_MODELS[1]);
    expect(out.result).toBe("oke");
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("menghormati preferredModel lalu melanjutkan sisa daftar", async () => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValueOnce(apiError(503, "UNAVAILABLE", "sibuk"))
      .mockResolvedValueOnce("oke");

    const out = await generateWithFallback(call, {
      preferredModel: "gemini-2.5-flash",
      delayMs: 0,
    });

    expect(call.mock.calls[0][0]).toBe("gemini-2.5-flash");
    // Sisa daftar tetap mengikuti urutan cadangan yang ditentukan.
    expect(call.mock.calls[1][0]).toBe("gemini-3.8-flash");
    expect(out.modelUsed).toBe("gemini-3.8-flash");
  });

  it("mencatat detail tiap model dan memakai 502 jika ada error non-retryable", async () => {
    const quota = apiError(429, "RESOURCE_EXHAUSTED", "Quota exceeded for quota metric 'requests'");
    const notFound = apiError(404, "NOT_FOUND", "models/gemini-3-flash-preview is not found");
    const badKey = apiError(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.");
    const unavailable = apiError(503, "UNAVAILABLE", "The model is overloaded. Please try again later.");

    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValueOnce(quota)
      .mockRejectedValueOnce(notFound)
      .mockRejectedValueOnce(badKey)
      .mockRejectedValueOnce(unavailable);

    const err = await generateWithFallback(call, { delayMs: 0 }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(GeminiFallbackError);
    expect((err as GeminiFallbackError).status).toBe(502);
    expect((err as GeminiFallbackError).errors).toEqual([
      {
        model: "gemini-3.8-flash",
        status: 429,
        statusText: "RESOURCE_EXHAUSTED",
        message: "Quota exceeded for quota metric 'requests'",
        raw: quota.message,
      },
      {
        model: "gemini-3-flash-preview",
        status: 404,
        statusText: "NOT_FOUND",
        message: "models/gemini-3-flash-preview is not found",
        raw: notFound.message,
      },
      {
        model: "gemini-2.5-flash",
        status: 400,
        statusText: "INVALID_ARGUMENT",
        message: "API key not valid. Please pass a valid API key.",
        raw: badKey.message,
      },
      {
        model: "gemini-2.5-pro",
        status: 503,
        statusText: "UNAVAILABLE",
        message: "The model is overloaded. Please try again later.",
        raw: unavailable.message,
      },
    ]);
    expect(call).toHaveBeenCalledTimes(GEMINI_FALLBACK_MODELS.length);
  });

  it("mengembalikan 503 dengan rincian saat semua model sedang sibuk", async () => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValue(apiError(503, "UNAVAILABLE", "high demand"));

    const err = await generateWithFallback(call, { delayMs: 0 }).catch((e: unknown) => e);
    const failure = err as GeminiFallbackError;

    expect(failure).toBeInstanceOf(GeminiFallbackError);
    expect(failure.status).toBe(503);
    expect(failure.message).toBe(
      "Semua model Gemini gagal. Lihat detail error per model pada field 'errors'."
    );
    expect(failure.modelsTried).toEqual([...GEMINI_FALLBACK_MODELS]);
    expect(failure.errors).toHaveLength(GEMINI_FALLBACK_MODELS.length);
    expect(failure.errors[0]).toMatchObject({
      model: "gemini-3.8-flash",
      status: 503,
      statusText: "UNAVAILABLE",
      message: "high demand",
    });
    expect(call).toHaveBeenCalledTimes(GEMINI_FALLBACK_MODELS.length);
  });
});
