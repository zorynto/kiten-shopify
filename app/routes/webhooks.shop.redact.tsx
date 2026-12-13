import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { forgetShop } from "../lib/settings.server";
import { dropClient } from "../lib/clients.server";

// Mandatory compliance webhook, sent 48 hours after an uninstall: everything kept for the shop is deleted (it should already be, by app/uninstalled).
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await authenticate.webhook(request);
  await db.session.deleteMany({ where: { shop } });
  await forgetShop(shop);
  dropClient(shop);
  return new Response();
};
