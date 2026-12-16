import { describe, expect, it, vi } from "vitest";
import {
  GeminiFallbackError,
  GEMINI_FALLBACK_MODELS,
  generateWithFallback,
} from "./server-smartread";

function apiError(status: number, message = "model overloaded") {
  return Object.assign(new Error(JSON.stringify({ error: { code: status, status: "UNAVAILABLE", message } })), {
    status,
    name: "ApiError",
  });
}

describe("generateWithFallback", () => {
  it.each([503, 429, 404])("berpindah ke model berikutnya pada status %i", async (status) => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValueOnce(apiError(status))
      .mockResolvedValueOnce("oke");

    const out = await generateWithFallback(call, { delayMs: 0 });

    expect(out.modelUsed).toBe(GEMINI_FALLBACK_MODELS[1]);
    expect(out.result).toBe("oke");
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("menghormati preferredModel lalu melanjutkan sisa daftar", async () => {
    const call = vi
      .fn<[string], Promise<string>>()
      .mockRejectedValueOnce(apiError(503))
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

  it("tidak mencoba model lain untuk error non-retryable", async () => {
    const call = vi.fn<[string], Promise<string>>().mockRejectedValue(apiError(400, "request tidak valid"));

    await expect(generateWithFallback(call, { delayMs: 0 })).rejects.toMatchObject({
      name: "GeminiFallbackError",
      message: "request tidak valid",
      status: 400,
      retryable: false,
    });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("memberi pesan bersih saat semua model sibuk", async () => {
    const call = vi.fn<[string], Promise<string>>().mockRejectedValue(apiError(503));

    const err = await generateWithFallback(call, { delayMs: 0 }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(GeminiFallbackError);
    expect((err as GeminiFallbackError).message).toBe(
      "Semua model Gemini sedang sibuk atau tidak tersedia. Silakan coba lagi beberapa saat."
    );
    expect((err as GeminiFallbackError).status).toBe(503);
    expect((err as GeminiFallbackError).modelsTried).toEqual([...GEMINI_FALLBACK_MODELS]);
    expect(call).toHaveBeenCalledTimes(GEMINI_FALLBACK_MODELS.length);
  });
});
