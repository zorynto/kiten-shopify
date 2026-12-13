// One Kiten client per shop, kept for the life of the process, so the requests-per-second limit is shared by every order of that shop that arrives together.
// (With more than one server process each has its own limit: set rps to the plan's limit divided by the number of processes, or put a shared limiter in front.)
import { createHash } from "node:crypto";
import { createClient, type Client } from "./kiten-client/index.ts";

const cache = new Map<string, { sig: string; client: Client }>();

export function clientFor(shop: string, apiKey: string, rps: number): Client {
  const sig = `${rps}:${createHash("sha256").update(apiKey).digest("hex").slice(0, 16)}`;
  const hit = cache.get(shop);
  if (hit && hit.sig === sig) return hit.client;
  // a webhook must be answered within a few seconds: one retry at most, a short timeout; Shopify itself delivers the webhook again when we answer 503
  const client = createClient({ apiKey, rps, maxRetries: 1, timeoutMs: 4000 });
  cache.set(shop, { sig, client });
  return client;
}

export const dropClient = (shop: string) => void cache.delete(shop);
