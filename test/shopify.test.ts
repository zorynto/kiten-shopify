import { test } from "node:test";
import assert from "node:assert/strict";
import fx from "./fixtures/real-responses.json" with { type: "json" };
import { adapt, KitenError } from "../app/lib/kiten-client/index.ts";
import { loadSecretKey, open, seal } from "../app/lib/secret.ts";
import { PREFECTURES, resolvePrefecture } from "../app/lib/prefectures.ts";
import { MAX_TEXT, buildAddress } from "../app/lib/order-address.ts";
import { METAFIELDS_SET, NAMESPACE, TAGS_ADD, TAG_CHECK, TAG_OK, decide } from "../app/lib/decide.ts";
import { processOrder, type AdminLike } from "../app/lib/process-order.ts";

const R = fx as Record<string, any>;
const A = (k: string) => adapt(R[k], "x");
const S = { reviewBelow: 4 as const, autoTag: true, writeMetafields: true };

// ---------------------------------------------------------------- secret
test("secret: round trip; the wrong shop, a changed byte or a short key all fail", () => {
  const key = loadSecretKey(Buffer.alloc(32, 7).toString("base64"));
  const s = seal("kiten_live_TESTONLY", key, "a.myshopify.com");
  assert.ok(s.startsWith("v1:") && !s.includes("TESTONLY"));
  assert.equal(open(s, key, "a.myshopify.com"), "kiten_live_TESTONLY");
  assert.throws(() => open(s, key, "b.myshopify.com"), "bound to its shop");
  const raw = Buffer.from(s.slice(3), "base64");
  raw[raw.length - 1] = (raw[raw.length - 1] as number) ^ 1;
  assert.throws(() => open(`v1:${raw.toString("base64")}`, key, "a.myshopify.com"));
  assert.notEqual(seal("x", key, "a"), seal("x", key, "a"), "a fresh IV every time");
  assert.throws(() => loadSecretKey("c2hvcnQ="));
  assert.throws(() => loadSecretKey(undefined));
});

// ---------------------------------------------------------------- prefectures
const EN = ["Hokkaido", "Aomori", "Iwate", "Miyagi", "Akita", "Yamagata", "Fukushima", "Ibaraki", "Tochigi", "Gunma", "Saitama", "Chiba", "Tokyo", "Kanagawa", "Niigata", "Toyama", "Ishikawa", "Fukui", "Yamanashi", "Nagano", "Gifu", "Shizuoka", "Aichi", "Mie", "Shiga", "Kyoto", "Osaka", "Hyogo", "Nara", "Wakayama", "Tottori", "Shimane", "Okayama", "Hiroshima", "Yamaguchi", "Tokushima", "Kagawa", "Ehime", "Kochi", "Fukuoka", "Saga", "Nagasaki", "Kumamoto", "Oita", "Miyazaki", "Kagoshima", "Okinawa"];

test("prefectures: all 47, by Japanese name, English name and code", () => {
  assert.equal(PREFECTURES.length, 47);
  PREFECTURES.forEach((ja, i) => {
    assert.equal(resolvePrefecture(ja, null), ja, ja);
    assert.equal(resolvePrefecture(EN[i], null), ja, EN[i]);
    assert.equal(resolvePrefecture(null, `JP-${String(i + 1).padStart(2, "0")}`), ja);
    assert.equal(resolvePrefecture("", String(i + 1)), ja);
  });
});

test("prefectures: the spellings Shopify and customers use", () => {
  assert.equal(resolvePrefecture("Tōkyō", null), "東京都");
  assert.equal(resolvePrefecture("Hokkaidō", null), "北海道");
  assert.equal(resolvePrefecture("Ōsaka", null), "大阪府");
  assert.equal(resolvePrefecture("Kyōto", null), "京都府");
  assert.equal(resolvePrefecture("Tokyo-to", null), "東京都");
  assert.equal(resolvePrefecture("Osaka Prefecture", null), "大阪府");
  assert.equal(resolvePrefecture("東京", null), "東京都");
  assert.equal(resolvePrefecture("ＴＯＫＹＯ", null), "東京都", "full-width letters");
  assert.equal(resolvePrefecture("Atlantis", null), null);
  assert.equal(resolvePrefecture(null, "JP-99"), null);
  assert.equal(resolvePrefecture(undefined, undefined), null);
});

// ---------------------------------------------------------------- order address
test("address: Shopify's fields become one Japanese string, building last", () => {
  const b = buildAddress({ country_code: "JP", province: "Tōkyō", province_code: "JP-13", city: "港区", address1: "六本木6-10-1", address2: "六本木ヒルズ森タワー 32階" });
  assert.deepEqual(b, { send: true, text: "東京都港区六本木6-10-1 六本木ヒルズ森タワー 32階", prefecture: "東京都" });
});

test("address: the prefecture is not doubled when the customer typed it already", () => {
  const b = buildAddress({ country_code: "JP", province: "東京都", city: "", address1: "東京都港区六本木6-10-1" });
  assert.equal(b.send && b.text, "東京都港区六本木6-10-1");
  const k = buildAddress({ country_code: "JP", province: "京都府", city: "京都市", address1: "中京区寺町通御池上る" });
  assert.equal(k.send && k.text, "京都府京都市中京区寺町通御池上る", "京都市 does not start with 京都府");
});

test("address: the customer's own characters are kept; only blanks are tidied", () => {
  const b = buildAddress({ country_code: "JP", province: "東京都", city: "港区", address1: "六本木６丁目　１０－１" });
  assert.equal(b.send && b.text, "東京都港区六本木６丁目 １０－１");
});

test("address: no prefecture found → still sent, without one (the model infers it)", () => {
  const b = buildAddress({ country_code: "JP", province: "", city: "町田市", address1: "森野6丁目" });
  assert.deepEqual(b, { send: true, text: "町田市森野6丁目", prefecture: null });
});

test("address: only Japan; nothing to send; a very long text is cut", () => {
  assert.deepEqual(buildAddress({ country_code: "US", city: "Austin", address1: "1 Main St" }), { send: false, why: "not_japan" });
  assert.deepEqual(buildAddress({ country: "Japan", province: "Tokyo", city: "港区", address1: "六本木" }).send, true);
  assert.deepEqual(buildAddress({ country: "Germany", city: "Berlin", address1: "x" }), { send: false, why: "not_japan" });
  assert.deepEqual(buildAddress({ country_code: "JP", province: "Tokyo" }), { send: false, why: "no_address" });
  assert.deepEqual(buildAddress(null), { send: false, why: "no_address" });
  const long = buildAddress({ country_code: "JP", city: "港区", address1: "あ".repeat(2000) });
  assert.equal(long.send && long.text.length, MAX_TEXT);
});

// ---------------------------------------------------------------- decide
test("decide: a good address gets kiten-ok and its metafields", () => {
  const d = decide("gid://shopify/Order/1", A("l5_isj"), S);
  assert.deepEqual(d.tags, [TAG_OK]);
  const by = Object.fromEntries(d.metafields.map((m) => [m.key, m]));
  assert.equal(by.level?.value, "L5");
  assert.equal(by.normalized?.value, "東京都町田市森野6丁目");
  assert.equal(by.lat?.type, "number_decimal");
  assert.match(by.lat?.value as string, /^35\.5521\d\d$/);
  assert.ok(d.metafields.every((m) => m.namespace === NAMESPACE && m.ownerId === "gid://shopify/Order/1"));
  assert.equal(by.review, undefined, "an empty value is not written: Shopify refuses it");
});

test("decide: no point found → kiten-check, and no lat/lon at all (never 0,0)", () => {
  const d = decide("gid://shopify/Order/1", A("l3_none"), S);
  assert.deepEqual(d.tags, [TAG_CHECK]);
  const keys = d.metafields.map((m) => m.key);
  assert.ok(!keys.includes("lat") && !keys.includes("lon") && !keys.includes("precision"));
  assert.equal(d.metafields.find((m) => m.key === "review")?.value, "要確認");
});

test("decide: the toggles", () => {
  assert.deepEqual(decide("g", A("l5_isj"), { ...S, autoTag: false }).tags, []);
  assert.deepEqual(decide("g", A("l5_isj"), { ...S, writeMetafields: false }).metafields, []);
  assert.deepEqual(decide("g", A("l3_isj"), { ...S, reviewBelow: 3 }).tags, [TAG_OK], "L3 counts as checked when the setting says so");
});

// ---------------------------------------------------------------- processOrder
function fakeAdmin(reply: (q: string) => any = () => ({ data: {} })) {
  const calls: { query: string; variables: any }[] = [];
  const admin: AdminLike = { graphql: async (query, { variables }) => { calls.push({ query, variables }); return { json: async () => reply(query) }; } };
  return { admin, calls };
}
const order = (over: any = {}) => ({
  admin_graphql_api_id: "gid://shopify/Order/123",
  shipping_address: { country_code: "JP", province: "Tokyo", province_code: "JP-13", city: "町田市", address1: "森野6丁目", address2: null },
  ...over,
});
const parserOf = (key = "l5_isj") => { const sent: string[] = []; return { sent, parse: async (t: string) => { sent.push(t); return A(key); } }; };

test("processOrder: parses the address, tags the order, writes the metafields", async () => {
  const { admin, calls } = fakeAdmin();
  const parser = parserOf();
  const r = await processOrder({ payload: order(), settings: S, parser, admin });
  assert.deepEqual(parser.sent, ["東京都町田市森野6丁目"]);
  assert.deepEqual(r, { kind: "done", level: 5, review: false, tags: [TAG_OK] });
  assert.equal(calls.length, 2);
  assert.equal(calls[0]!.query, TAGS_ADD);
  assert.deepEqual(calls[0]!.variables, { id: "gid://shopify/Order/123", tags: [TAG_OK] });
  assert.equal(calls[1]!.query, METAFIELDS_SET);
  assert.ok(calls[1]!.variables.metafields.length >= 4);
});

test("processOrder: a foreign or empty address is not sent and not billed", async () => {
  const { admin, calls } = fakeAdmin();
  const parser = parserOf();
  const us = await processOrder({ payload: order({ shipping_address: { country_code: "US", city: "Austin", address1: "1 Main St" } }), settings: S, parser, admin });
  assert.deepEqual(us, { kind: "skipped", why: "not_japan" });
  const none = await processOrder({ payload: order({ shipping_address: null }), settings: S, parser, admin });
  assert.deepEqual(none, { kind: "skipped", why: "no_address" });
  const noid = await processOrder({ payload: {}, settings: S, parser, admin });
  assert.deepEqual(noid, { kind: "skipped", why: "no_id" });
  assert.equal(parser.sent.length, 0);
  assert.equal(calls.length, 0);
});

test("processOrder: order id falls back to the numeric id", async () => {
  const { admin, calls } = fakeAdmin();
  await processOrder({ payload: order({ admin_graphql_api_id: undefined, id: 99 }), settings: S, parser: parserOf(), admin });
  assert.equal(calls[0]!.variables.id, "gid://shopify/Order/99");
});

test("processOrder: Kiten errors: waiting can help → retry; key, plan or limit → failed", async () => {
  const { admin, calls } = fakeAdmin();
  const failing = (code: any, status?: number) => ({ parse: async () => { throw new KitenError(code, status ?? null); } });
  for (const code of ["rate", "busy", "network", "timeout", "server"]) {
    assert.deepEqual(await processOrder({ payload: order(), settings: S, parser: failing(code), admin }), { kind: "retry", code });
  }
  for (const code of ["auth", "quota", "forbidden", "bad_request", "bad_response"]) {
    assert.deepEqual(await processOrder({ payload: order(), settings: S, parser: failing(code), admin }), { kind: "failed", code });
  }
  assert.equal(calls.length, 0, "nothing is written on the order when Kiten did not answer");
});

test("processOrder: Shopify's own errors are thrown, so the webhook is delivered again", async () => {
  const userErr = fakeAdmin(() => ({ data: { tagsAdd: { userErrors: [{ field: ["id"], message: "not found" }] } } }));
  await assert.rejects(processOrder({ payload: order(), settings: S, parser: parserOf(), admin: userErr.admin }), /shopify:tagsAdd/);
  const gqlErr = fakeAdmin(() => ({ errors: [{ message: "Throttled" }] }));
  await assert.rejects(processOrder({ payload: order(), settings: S, parser: parserOf(), admin: gqlErr.admin }), /shopify:/);
});

test("bundled kiten-client exposes adapt and OUTPUT_FIELDS cleanly", async () => {
  const mod = await import("../app/lib/kiten-client/index.ts");
  assert.equal(typeof mod.adapt, "function");
  assert.equal(typeof mod.createClient, "function");
  assert.ok(Array.isArray(mod.OUTPUT_FIELDS) && mod.OUTPUT_FIELDS.length >= 18);
});
