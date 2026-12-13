// An order's shipping address (the JSON of the orders/create webhook) → one string for Kiten. Japan only.
import { resolvePrefecture } from "./prefectures.ts";

export interface ShippingAddress {
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  province?: string | null;
  province_code?: string | null;
  country_code?: string | null;
  country?: string | null;
}

export type Built = { send: true; text: string; prefecture: string | null } | { send: false; why: "no_address" | "not_japan" };

// The text is sent as the merchant's customer typed it (only blanks are tidied): normalising it is the model's job.
const t = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, " ").trim();
// for matching only (country, prefecture): full-width and half-width forms count as the same
const k = (v: string | null | undefined) => t(v).normalize("NFKC");
export const MAX_TEXT = 500;

export function buildAddress(a: ShippingAddress | null | undefined): Built {
  if (!a) return { send: false, why: "no_address" };
  const cc = k(a.country_code).toUpperCase();
  const country = k(a.country).toLowerCase();
  if (cc ? cc !== "JP" : country !== "japan" && country !== "日本") return { send: false, why: "not_japan" };

  let body = t(a.city) + t(a.address1);
  if (!body) return { send: false, why: "no_address" };
  // the prefecture is added only when the text does not start with it already (some stores type the whole address into one line)
  const prefecture = resolvePrefecture(a.province, a.province_code);
  if (prefecture && !body.startsWith(prefecture)) body = prefecture + body;
  const building = t(a.address2);
  const text = (building ? `${body} ${building}` : body).slice(0, MAX_TEXT);
  return { send: true, text, prefecture };
}
