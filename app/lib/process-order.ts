// One new order: build the address, ask Kiten, write the verdict on the order. No Shopify framework in here, so it is tested in Node.
import { KitenError, type ErrorCode, type Level, type ParsedAddress } from "./kiten-client/index.ts";
import { buildAddress, type ShippingAddress } from "./order-address.ts";
import { METAFIELDS_SET, TAGS_ADD, decide, type Settings } from "./decide.ts";

export interface AdminLike {
  graphql(query: string, opts: { variables: Record<string, unknown> }): Promise<{ json(): Promise<any> }>;
}
export interface Parser { parse(text: string): Promise<ParsedAddress> }

export type Result =
  | { kind: "skipped"; why: "no_address" | "not_japan" | "no_id" }
  | { kind: "done"; level: Level | null; review: boolean; tags: string[] }
  /** Waiting can help: answer the webhook with an error so Shopify sends it again. */
  | { kind: "retry"; code: ErrorCode }
  /** Another try would fail the same way (key, plan, limit, request): answer 200, show the merchant. */
  | { kind: "failed"; code: ErrorCode };

async function run(admin: AdminLike, query: string, variables: Record<string, unknown>, field: string): Promise<void> {
  const res = await admin.graphql(query, { variables });
  const body = await res.json();
  const errors = body?.errors?.length ? body.errors : body?.data?.[field]?.userErrors;
  // thrown on purpose: the route answers 500 and Shopify delivers the webhook again (writing a tag or a metafield twice changes nothing)
  if (errors && errors.length) throw new Error(`shopify:${field}`);
}

export async function processOrder(o: { payload: any; settings: Settings; parser: Parser; admin: AdminLike }): Promise<Result> {
  const id: string | null = typeof o.payload?.admin_graphql_api_id === "string" ? o.payload.admin_graphql_api_id : o.payload?.id ? `gid://shopify/Order/${o.payload.id}` : null;
  if (!id) return { kind: "skipped", why: "no_id" };
  const built = buildAddress(o.payload.shipping_address as ShippingAddress | undefined);
  if (!built.send) return { kind: "skipped", why: built.why };

  let parsed: ParsedAddress;
  try {
    parsed = await o.parser.parse(built.text);
  } catch (e) {
    const code = e instanceof KitenError ? e.code : "network";
    return e instanceof KitenError && !e.retryable ? { kind: "failed", code } : { kind: "retry", code };
  }

  const v = decide(id, parsed, o.settings);
  if (v.tags.length) await run(o.admin, TAGS_ADD, { id, tags: v.tags }, "tagsAdd");
  if (v.metafields.length) await run(o.admin, METAFIELDS_SET, { metafields: v.metafields }, "metafieldsSet");
  return { kind: "done", level: parsed.level, review: v.tags.includes("kiten-check"), tags: v.tags };
}
