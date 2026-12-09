import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function loadKey(keyB64?: string): Buffer {
  const raw = keyB64 ?? process.env.ENCRYPTION_KEY;
  if (!raw) throw new Error("ENCRYPTION_KEY is not configured");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes (base64)");
  return key;
}

/** AES-256-GCM. Output format: base64(iv).base64(tag).base64(ciphertext). */
export function encrypt(plaintext: string, keyB64?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", loadKey(keyB64), iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decrypt(payload: string, keyB64?: string): string {
  const [iv, tag, data] = payload.split(".").map((p) => Buffer.from(p, "base64"));
  if (!iv || !tag || !data) throw new Error("Malformed ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", loadKey(keyB64), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

const SECRET_KEY = /(key|secret|token|password|authorization|creds?|credential)/i;
const SECRET_VALUE = /\b(sk-[A-Za-z0-9_-]{8,}|sk-ant-[A-Za-z0-9_-]{8,}|bb_live_[A-Za-z0-9]{8,}|Bearer\s+[A-Za-z0-9._-]{8,})/g;

/** Deep-redacts secret-looking keys and values for logging. */
export function redact<T>(value: T): T {
  if (typeof value === "string") return value.replace(SECRET_VALUE, "[REDACTED]") as T;
  if (Array.isArray(value)) return value.map(redact) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, SECRET_KEY.test(k) ? "[REDACTED]" : redact(v)]),
    ) as T;
  }
  return value;
}
