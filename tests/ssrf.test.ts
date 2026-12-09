import { describe, expect, it } from "vitest";
import { assertSafeUrl, isBlockedIp, safeFetch } from "@/lib/security/ssrf";

const resolveTo =
  (...ips: string[]) =>
  async () =>
    ips;

describe("isBlockedIp", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
  ])("blocks %s", (ip) => expect(isBlockedIp(ip)).toBe(true));
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])("allows %s", (ip) => expect(isBlockedIp(ip)).toBe(false));
});

describe("assertSafeUrl", () => {
  it("requires https", async () => {
    await expect(assertSafeUrl("http://example.com", resolveTo("93.184.216.34"))).rejects.toThrow(/https/);
  });
  it("blocks hosts that resolve to any private address", async () => {
    await expect(assertSafeUrl("https://evil.example", resolveTo("93.184.216.34", "127.0.0.1"))).rejects.toThrow(/private/);
  });
  it("blocks metadata IP literals and localhost", async () => {
    await expect(assertSafeUrl("https://169.254.169.254/latest")).rejects.toThrow();
    await expect(assertSafeUrl("https://localhost/x", resolveTo("8.8.8.8"))).rejects.toThrow();
    await expect(assertSafeUrl("https://[::1]/x")).rejects.toThrow();
  });
  it("rejects credentials in URL", async () => {
    await expect(assertSafeUrl("https://u:p@example.com", resolveTo("8.8.8.8"))).rejects.toThrow(/Credentials/);
  });
  it("allows public hosts", async () => {
    await expect(assertSafeUrl("https://api.example.com/chat", resolveTo("93.184.216.34"))).resolves.toBeInstanceOf(URL);
  });
});

describe("safeFetch", () => {
  it("re-checks redirects and blocks a redirect to a private host", async () => {
    const fetchImpl = (async () =>
      new Response(null, { status: 302, headers: { location: "https://internal.example/admin" } })) as unknown as typeof fetch;
    const resolver = async (h: string) => (h === "internal.example" ? ["10.0.0.5"] : ["93.184.216.34"]);
    await expect(safeFetch("https://api.example.com", { fetchImpl, resolver })).rejects.toThrow(/private/);
  });
  it("caps response size", async () => {
    const fetchImpl = (async () => new Response("x".repeat(5000))) as unknown as typeof fetch;
    await expect(
      safeFetch("https://api.example.com", { fetchImpl, resolver: resolveTo("93.184.216.34"), maxBytes: 100 }),
    ).rejects.toThrow(/too large/);
  });
  it("returns the body for normal responses", async () => {
    const fetchImpl = (async () => new Response('{"ok":true}')) as unknown as typeof fetch;
    await expect(safeFetch("https://api.example.com", { fetchImpl, resolver: resolveTo("93.184.216.34") })).resolves.toEqual({
      status: 200,
      text: '{"ok":true}',
    });
  });
});
