import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { forgetShop } from "../lib/settings.server";
import { dropClient } from "../lib/clients.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop } = await authenticate.webhook(request);
  // the session AND the stored Kiten API key go with the app
  await db.session.deleteMany({ where: { shop } });
  await forgetShop(shop);
  dropClient(shop);
  return new Response();
};
