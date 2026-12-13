import db from "../db.server";
import { loadSecretKey, open, seal } from "./secret.ts";
import type { Level } from "./kiten-client/index.ts";

const secretKey = () => loadSecretKey(process.env.ENCRYPTION_KEY);

export const getSettings = (shop: string) => db.setting.findUnique({ where: { shop } });

/** The stored key, or null when none is stored or it cannot be opened (wrong ENCRYPTION_KEY, or a row from another shop). */
export function readKey(s: { shop: string; apiKeySealed: string | null }): string | null {
  if (!s.apiKeySealed) return null;
  try {
    return open(s.apiKeySealed, secretKey(), s.shop);
  } catch {
    return null;
  }
}

export interface Choices { rps: number; reviewBelow: Level; autoTag: boolean; writeMetafields: boolean }

/** `apiKey` undefined = keep the stored one. */
export async function saveSettings(shop: string, choices: Choices, apiKey?: string): Promise<void> {
  const data = { ...choices, ...(apiKey ? { apiKeySealed: seal(apiKey, secretKey(), shop) } : {}) };
  await db.setting.upsert({ where: { shop }, create: { shop, ...data }, update: data });
}

export async function noteResult(shop: string, error: string | null): Promise<void> {
  await db.setting.updateMany({ where: { shop }, data: { lastError: error, lastErrorAt: error ? new Date() : null } });
}

export async function forgetShop(shop: string): Promise<void> {
  await db.setting.deleteMany({ where: { shop } });
}
