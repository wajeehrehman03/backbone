import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type Resolver = (host: string) => Promise<string[]>;

export class SsrfError extends Error {}

const defaultResolver: Resolver = async (host) => (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, o) => (acc << 8) + Number(o), 0) >>> 0;
}

const V4_BLOCKS: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local + cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function isBlockedV4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  return V4_BLOCKS.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (ipv4ToInt(base) & mask);
  });
}

/** True when an address is private, loopback, link-local, metadata, ULA or otherwise non-public. */
export function isBlockedIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isBlockedV4(ip);
  if (kind !== 6) return true;
  const v6 = ip.toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = v6.match(/^(?:0*:)*:?ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isBlockedV4(mapped[1]);
  if (v6 === "::" || v6 === "::1") return true;
  if (/^f[cd]/.test(v6)) return true; // fc00::/7 ULA
  if (/^fe[89ab]/.test(v6)) return true; // fe80::/10 link-local
  if (/^ff/.test(v6)) return true; // multicast
  if (v6.startsWith("fd00:ec2")) return true; // AWS metadata v6
  if (/^(0*:)*:?ffff:/.test(v6)) return true; // other mapped forms
  if (v6.startsWith("64:ff9b:")) return true; // NAT64 can reach v4 private space
  return false;
}

/** Validates the URL is https and every resolved address is public. Returns the parsed URL. */
export async function assertSafeUrl(raw: string, resolver: Resolver = defaultResolver): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SsrfError("Invalid URL");
  }
  if (url.protocol !== "https:") throw new SsrfError("Only https endpoints are allowed");
  if (url.username || url.password) throw new SsrfError("Credentials in URL are not allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) {
    throw new SsrfError("Host is not allowed");
  }
  const addrs = isIP(host) ? [host] : await resolver(host).catch(() => [] as string[]);
  if (addrs.length === 0) throw new SsrfError("Host did not resolve");
  if (addrs.some(isBlockedIp)) throw new SsrfError("Host resolves to a private or reserved address");
  return url;
}

export type SafeFetchOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  resolver?: Resolver;
  fetchImpl?: typeof fetch;
};

/** fetch() with SSRF checks on every hop, manual redirects, a timeout and a response size cap. */
export async function safeFetch(raw: string, opts: SafeFetchOptions = {}): Promise<{ status: number; text: string }> {
  const { timeoutMs = 20_000, maxBytes = 1_000_000, maxRedirects = 3, resolver, fetchImpl = fetch } = opts;
  let current = raw;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const url = await assertSafeUrl(current, resolver);
    const res = await fetchImpl(url, {
      method: opts.method ?? "POST",
      headers: opts.headers,
      body: opts.body,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, url).toString();
      continue;
    }
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > maxBytes) throw new SsrfError("Response too large");
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new SsrfError("Response too large");
        }
        chunks.push(value);
      }
    }
    return { status: res.status, text: Buffer.concat(chunks).toString("utf8") };
  }
  throw new SsrfError("Too many redirects");
}
