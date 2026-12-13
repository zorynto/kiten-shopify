// From one result to what is written on the order: tags and metafields.
import { FIELD_BY_ID, needsReview, type FieldId, type Level, type ParsedAddress } from "./kiten-client/index.ts";

export const NAMESPACE = "zorynto_kiten";
export const TAG_OK = "kiten-ok";
export const TAG_CHECK = "kiten-check";

export interface Settings { reviewBelow: Level; autoTag: boolean; writeMetafields: boolean }
export interface MetafieldInput { ownerId: string; namespace: string; key: string; type: string; value: string }

/** Metafields on the order. The key is the field id of the shared list, so the three add-ons name things the same way. */
export const METAFIELDS: { id: FieldId; type: "single_line_text_field" | "number_decimal" }[] = [
  { id: "normalized", type: "single_line_text_field" },
  { id: "level", type: "single_line_text_field" },
  { id: "reason", type: "single_line_text_field" },
  { id: "precision", type: "single_line_text_field" },
  { id: "approx", type: "single_line_text_field" },
  { id: "lat", type: "number_decimal" },
  { id: "lon", type: "number_decimal" },
  { id: "review", type: "single_line_text_field" },
];

export function decide(orderId: string, a: ParsedAddress, s: Settings): { tags: string[]; metafields: MetafieldInput[] } {
  const metafields: MetafieldInput[] = [];
  if (s.writeMetafields) {
    for (const m of METAFIELDS) {
      const v = FIELD_BY_ID[m.id].get(a, s.reviewBelow);
      // Shopify refuses an empty value, so an empty one is simply not written (no 0,0 for a point that was not found)
      if (v === null || v === "") continue;
      metafields.push({ ownerId: orderId, namespace: NAMESPACE, key: m.id, type: m.type, value: typeof v === "number" ? v.toFixed(6) : v });
    }
  }
  const tags = s.autoTag ? [needsReview(a, s.reviewBelow) ? TAG_CHECK : TAG_OK] : [];
  return { tags, metafields };
}

// GraphQL (Admin API). userErrors are returned with HTTP 200, so the caller must read them.
export const TAGS_ADD = `#graphql
  mutation zorynto_tags($id: ID!, $tags: [String!]!) {
    tagsAdd(id: $id, tags: $tags) { userErrors { field message } }
  }`;
export const METAFIELDS_SET = `#graphql
  mutation zorynto_meta($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) { userErrors { field message code } }
  }`;
export const DEFINITION_CREATE = `#graphql
  mutation zorynto_def($definition: MetafieldDefinitionInput!) {
    metafieldDefinitionCreate(definition: $definition) { createdDefinition { id } userErrors { field message code } }
  }`;
export const REVIEW_ORDERS = `#graphql
  query zorynto_review($query: String!) {
    orders(first: 50, query: $query, sortKey: CREATED_AT, reverse: true) {
      nodes {
        id
        name
        createdAt
        shippingAddress { province city address1 address2 zip }
        reason: metafield(namespace: "${NAMESPACE}", key: "reason") { value }
        level: metafield(namespace: "${NAMESPACE}", key: "level") { value }
      }
    }
  }`;

export const DEFINITION_NAMES: Record<string, string> = {
  normalized: "正規化した住所", level: "検証レベル", reason: "検証の理由", precision: "座標の精度", approx: "座標の種類", lat: "緯度", lon: "経度", review: "要確認",
};
