// The merchant's Kiten API key is stored encrypted (AES-256-GCM) and bound to the shop it belongs to, so a row copied to another shop cannot be opened.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export function loadSecretKey(b64: string | undefined): Buffer {
  const key = Buffer.from(b64 ?? "", "base64");
  if (key.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64 encoded (openssl rand -base64 32)");
  return key;
}

export function seal(plain: string, key: Buffer, shop: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(shop));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64")}`;
}

export function open(sealed: string, key: Buffer, shop: string): string {
  if (!sealed.startsWith("v1:")) throw new Error("unknown format");
  const raw = Buffer.from(sealed.slice(3), "base64");
  const d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  d.setAAD(Buffer.from(shop));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}
