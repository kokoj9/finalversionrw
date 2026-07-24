// AES-256-GCM encryption for sensitive tokens (Google refresh tokens).
// The key comes from TOKEN_ENCRYPTION_KEY (64 hex chars = 32 bytes).
// If not set, derives from SESSION_SECRET so demo mode still works.
// NEVER commit real keys. Generate with: openssl rand -hex 32
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { config } from "@/lib/config";

const ALGO = "aes-256-gcm";
const IV_LEN = 12; // GCM standard IV length
const SALT = "repengine-token-salt-v1";

let cachedKey: Buffer | null = null;

function getKey(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (raw && /^[0-9a-fA-F]{64}$/.test(raw)) {
    cachedKey = Buffer.from(raw, "hex");
  } else {
    // Derive from SESSION_SECRET for demo mode
    cachedKey = scryptSync(config.sessionSecret, SALT, 32);
  }
  return cachedKey;
}

/** Encrypt a plaintext string. Returns a base64 string containing iv + ciphertext + auth tag. */
export function encrypt(plaintext: string): string {
  if (!plaintext) return "";
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Format: iv(12) + tag(16) + ciphertext
  const combined = Buffer.concat([iv, tag, enc]);
  return combined.toString("base64");
}

/** Decrypt an encrypted string produced by encrypt(). Returns plaintext or null on failure. */
export function decrypt(encrypted: string): string | null {
  if (!encrypted) return null;
  try {
    const combined = Buffer.from(encrypted, "base64");
    if (combined.length < IV_LEN + 16) return null;
    const iv = combined.subarray(0, IV_LEN);
    const tag = combined.subarray(IV_LEN, IV_LEN + 16);
    const ciphertext = combined.subarray(IV_LEN + 16);
    const decipher = createDecipheriv(ALGO, getKey(), iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return dec.toString("utf8");
  } catch {
    return null;
  }
}
