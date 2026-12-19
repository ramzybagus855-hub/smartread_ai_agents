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

function makeCallMock(results: Array<Error | string>) {
  let index = 0;
  return vi.fn(async (model: string): Promise<string> => {
    void model;
    const next = results[Math.min(index, results.length - 1)];
    index += 1;
    if (next instanceof Error) throw next;
    return next;
  });
}

describe("generateWithFallback", () => {
  it("falls back to next model on retryable error (503) after retries", async () => {
    const call = makeCallMock([
      apiError(503, "UNAVAILABLE", "sibuk"),
      apiError(503, "UNAVAILABLE", "sibuk"),
      apiError(503, "UNAVAILABLE", "sibuk"), // model1: initial + 1 retry
      "oke",
    ]);

    const out = await generateWithFallback(call);

    expect(out.modelUsed).toBe(GEMINI_FALLBACK_MODELS[1]);
    expect(out.result).toBe("oke");
    // 2 attempts for first model + 2 attempts before success on second model
    expect(call).toHaveBeenCalledTimes(4);
  });

  it("respects preferredModel then continues with fallback list", async () => {
    const call = makeCallMock([
      apiError(503, "UNAVAILABLE", "sibuk"),
      apiError(503, "UNAVAILABLE", "sibuk"),
      apiError(503, "UNAVAILABLE", "sibuk"),
      "oke",
    ]);

    const out = await generateWithFallback(call, { preferredModel: "gemini-2.5-pro" });

    expect(call.mock.calls[0][0]).toBe("gemini-2.5-pro");
    expect(call.mock.calls[3][0]).toBe(GEMINI_FALLBACK_MODELS[0]);
    expect(out.modelUsed).toBe(GEMINI_FALLBACK_MODELS[0]);
  });

  it("collects error details and reports 503 when all models are busy", async () => {
    const call = vi.fn(async (model: string): Promise<string> => {
      void model;
      throw apiError(503, "UNAVAILABLE", "high demand");
    });

    const err = await generateWithFallback(call).catch((e: unknown) => e);
    const failure = err as GeminiFallbackError;

    expect(failure).toBeInstanceOf(GeminiFallbackError);
    expect(failure.status).toBe(503);
    expect(failure.modelsTried).toEqual([...GEMINI_FALLBACK_MODELS]);
    // Each model: 1 initial attempt + 1 retry = 2 errors per model.
    expect(failure.errors).toHaveLength(GEMINI_FALLBACK_MODELS.length * 2);
    expect(failure.errors[0]).toMatchObject({
      model: GEMINI_FALLBACK_MODELS[0],
      status: 503,
      statusText: "UNAVAILABLE",
      message: "high demand",
    });
  });
});
