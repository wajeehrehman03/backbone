import { createHash, randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Returns the plaintext key (shown once), its sha256 hash (stored) and a display prefix. */
export function generateApiKey() {
  const bytes = randomBytes(32);
  const body = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  const key = `bb_live_${body}`;
  return { key, hash: hashApiKey(key), prefix: key.slice(0, 12) };
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** Unguessable token for shared report links. */
export function shareToken(): string {
  return randomBytes(24).toString("base64url");
}
