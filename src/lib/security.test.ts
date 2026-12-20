import { describe, expect, it } from "vitest";
import {
  SMARTREAD_SYSTEM_INSTRUCTION,
  jsonError,
  makeSessionId,
  redactSecrets,
  redactValue,
} from "./server-smartread";

const FAKE_KEY = "AIzaTEST_SECRET_SHOULD_NOT_LEAK_1234567890";

describe("secret redaction", () => {
  it("scrubs keys from strings", () => {
    expect(redactSecrets(`failed: ${FAKE_KEY}`)).not.toContain(FAKE_KEY);
    expect(redactSecrets("url?key=abc123&x=1")).not.toContain("abc123");
    expect(redactSecrets("x-goog-api-key: supersecret")).not.toContain("supersecret");
  });

  it("scrubs nested values in error payloads", () => {
    const nested = redactValue({
      details: [`bad request https://example.com/?key=${FAKE_KEY}`],
      errors: [{ raw: `Invalid API key: ${FAKE_KEY}` }],
    }) as { details: string[]; errors: Array<{ raw: string }> };
    expect(JSON.stringify(nested)).not.toContain(FAKE_KEY);
  });

  it("jsonError redacts details and errors extras", async () => {
    const res = jsonError("boom", 502, {
      stage: "gemini_call",
      details: [`model: [400] ${FAKE_KEY}`],
      errors: [{ message: `bad key ${FAKE_KEY}` }],
    });
    const text = await res.text();
    expect(res.status).toBe(502);
    expect(text).not.toContain(FAKE_KEY);
    expect(text).toContain("[REDACTED]");
  });
});

describe("session id generation", () => {
  it("generates opaque random session ids", () => {
    const a = makeSessionId();
    const b = makeSessionId();
    expect(a).toMatch(/^sess_[0-9a-f]{32}$/);
    expect(a).not.toBe(b);
  });
});

describe("system instruction", () => {
  it("instructs the model to treat documents as data and never leak secrets", () => {
    expect(SMARTREAD_SYSTEM_INSTRUCTION).toContain("ATURAN KEAMANAN");
    expect(SMARTREAD_SYSTEM_INSTRUCTION).toContain("API key");
  });
});
