import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateApiKey, hashApiKey } from "@/lib/security/apikey";
import { decrypt, encrypt, redact } from "@/lib/security/crypto";

const key = randomBytes(32).toString("base64");

describe("AES-256-GCM", () => {
  it("round-trips and uses a fresh IV", () => {
    const a = encrypt("sk-test-secret", key);
    const b = encrypt("sk-test-secret", key);
    expect(a).not.toBe(b);
    expect(decrypt(a, key)).toBe("sk-test-secret");
  });
  it("detects tampering and wrong keys", () => {
    const c = encrypt("hello", key);
    const [iv, tag, data] = c.split(".");
    const flipped = Buffer.from(data, "base64");
    flipped[0] ^= 1;
    expect(() => decrypt([iv, tag, flipped.toString("base64")].join("."), key)).toThrow();
    expect(() => decrypt(c, randomBytes(32).toString("base64"))).toThrow();
  });
  it("rejects short keys", () => {
    expect(() => encrypt("x", randomBytes(16).toString("base64"))).toThrow();
  });
});

describe("redact / api keys", () => {
  it("redacts secret keys and values", () => {
    const out = redact({ apiKey: "abc", nested: { note: "use sk-abcdefghijkl now" }, ok: 1 });
    expect(out).toEqual({ apiKey: "[REDACTED]", nested: { note: "use [REDACTED] now" }, ok: 1 });
  });
  it("generates hashed keys", () => {
    const k = generateApiKey();
    expect(k.key.startsWith("bb_live_")).toBe(true);
    expect(k.hash).toBe(hashApiKey(k.key));
    expect(k.hash).not.toContain(k.key);
  });
});
