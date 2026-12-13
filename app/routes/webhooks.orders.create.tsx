import type { ActionFunctionArgs } from "react-router";
import { authenticate, unauthenticated } from "../shopify.server";
import { getSettings, noteResult, readKey } from "../lib/settings.server";
import { clientFor } from "../lib/clients.server";
import { processOrder } from "../lib/process-order";
import type { Level } from "../lib/kiten-client";

// A new order: check its shipping address with Kiten, tag the order, write the result in its metafields.
// 200 = handled (or nothing to do). 503 = try again later (Shopify redelivers). A thrown error = 500, also redelivered.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);

  const settings = await getSettings(shop);
  const key = settings ? readKey(settings) : null;
  if (!settings || !key) return new Response(); // not set up yet

  const { admin } = await unauthenticated.admin(shop);
  const result = await processOrder({
    payload,
    settings: { reviewBelow: settings.reviewBelow as Level, autoTag: settings.autoTag, writeMetafields: settings.writeMetafields },
    parser: clientFor(shop, key, settings.rps),
    admin,
  });

  if (result.kind === "retry") return new Response(null, { status: 503 });
  if (result.kind === "failed") await noteResult(shop, result.code);
  else if (result.kind === "done" && settings.lastError) await noteResult(shop, null);
  return new Response();
};
