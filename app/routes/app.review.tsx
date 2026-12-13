import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { REVIEW_ORDERS, TAG_CHECK } from "../lib/decide";

// The orders Kiten flagged (tag kiten-check). The list is read from Shopify each time: this app keeps no copy of any order.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const res = await admin.graphql(REVIEW_ORDERS, { variables: { query: `tag:${TAG_CHECK}` } });
  const body = await res.json();
  const nodes: any[] = body?.data?.orders?.nodes ?? [];
  return {
    orders: nodes.map((o) => {
      const a = o.shippingAddress ?? {};
      return {
        id: String(o.id).split("/").pop() as string,
        name: String(o.name),
        createdAt: String(o.createdAt).slice(0, 10),
        address: [a.province, a.city, a.address1, a.address2].filter(Boolean).join(" "),
        level: (o.level?.value as string | undefined) ?? "",
        reason: (o.reason?.value as string | undefined) ?? "",
      };
    }),
  };
};

export default function Review() {
  const { orders } = useLoaderData<typeof loader>();
  return (
    <s-page heading="要確認の注文">
      <s-section>
        {orders.length === 0 ? (
          <s-paragraph>確認が必要な注文は、ありません。</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>注文</s-table-header>
              <s-table-header>日付</s-table-header>
              <s-table-header>配送先</s-table-header>
              <s-table-header>検証</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {orders.map((o) => (
                <s-table-row key={o.id}>
                  <s-table-cell>
                    <s-link href={`shopify:admin/orders/${o.id}`}>{o.name}</s-link>
                  </s-table-cell>
                  <s-table-cell>{o.createdAt}</s-table-cell>
                  <s-table-cell>{o.address}</s-table-cell>
                  <s-table-cell>{[o.level, o.reason].filter(Boolean).join("：")}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
      <s-section slot="aside" heading="使い方">
        <s-paragraph>住所を直したら、注文のタグ「kiten-check」を外してください。外した注文は、この一覧から消えます。</s-paragraph>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
