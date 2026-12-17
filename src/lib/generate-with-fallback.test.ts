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
  it("falls back to next model on retryable error (503) after retries", async () => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValueOnce(apiError(503, "UNAVAILABLE", "sibuk"))
      .mockRejectedValueOnce(apiError(503, "UNAVAILABLE", "sibuk"))
      .mockRejectedValueOnce(apiError(503, "UNAVAILABLE", "sibuk")) // model1: initial + 2 retries
      .mockResolvedValueOnce("oke");

    const out = await generateWithFallback(call);

    expect(out.modelUsed).toBe(GEMINI_FALLBACK_MODELS[1]);
    expect(out.result).toBe("oke");
    // 3 attempts for first model + 1 success on second
    expect(call).toHaveBeenCalledTimes(4);
  });

  it("respects preferredModel then continues with fallback list", async () => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValueOnce(apiError(503, "UNAVAILABLE", "sibuk"))
      .mockRejectedValueOnce(apiError(503, "UNAVAILABLE", "sibuk"))
      .mockRejectedValueOnce(apiError(503, "UNAVAILABLE", "sibuk"))
      .mockResolvedValueOnce("oke");

    const out = await generateWithFallback(call, { preferredModel: "gemini-2.5-pro" });

    expect(call.mock.calls[0][0]).toBe("gemini-2.5-pro");
    expect(call.mock.calls[3][0]).toBe("gemini-2.5-flash");
    expect(out.modelUsed).toBe("gemini-2.5-flash");
  });

  it("collects error details and reports 503 when all models are busy", async () => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValue(apiError(503, "UNAVAILABLE", "high demand"));

    const err = await generateWithFallback(call).catch((e: unknown) => e);
    const failure = err as GeminiFallbackError;

    expect(failure).toBeInstanceOf(GeminiFallbackError);
    expect(failure.status).toBe(503);
    expect(failure.modelsTried).toEqual([...GEMINI_FALLBACK_MODELS]);
    // each model: 1 initial + 2 retries = 3 errors per model
    expect(failure.errors).toHaveLength(GEMINI_FALLBACK_MODELS.length * 3);
    expect(failure.errors[0]).toMatchObject({
      model: "gemini-2.5-flash",
      status: 503,
      statusText: "UNAVAILABLE",
      message: "high demand",
    });
  });
});
