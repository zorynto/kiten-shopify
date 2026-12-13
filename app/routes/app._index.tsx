import { useEffect, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getSettings, readKey, saveSettings } from "../lib/settings.server";
import { createClient, describeError, cleanKey, LEVEL_NAME_JA, type ErrorCode, type Level } from "../lib/kiten-client";
import { DEFINITION_CREATE, DEFINITION_NAMES, METAFIELDS, NAMESPACE } from "../lib/decide";

const SAMPLE = "東京都千代田区永田町1-7-1"; // a public building: used only by "接続を確かめる"

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const s = await getSettings(session.shop);
  return {
    keyStored: !!s?.apiKeySealed,
    rps: s?.rps ?? 2,
    reviewBelow: s?.reviewBelow ?? 4,
    autoTag: s?.autoTag ?? true,
    writeMetafields: s?.writeMetafields ?? true,
    lastError: s?.lastError ? describeError({ code: s.lastError as ErrorCode }) : null,
  };
};

type Reply = { ok: boolean; message: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<Reply> => {
  const { admin, session } = await authenticate.admin(request);
  const f = await request.formData();
  const intent = String(f.get("intent"));
  const typed = cleanKey(String(f.get("apiKey") ?? ""));
  if (typed && !typed.startsWith("kiten_")) return { ok: false, message: "APIキーの形式が正しくありません。kiten_ で始まる文字列を入力してください。" };

  const stored = await getSettings(session.shop);
  const key = typed || (stored ? readKey(stored) : null);
  if (!key) return { ok: false, message: describeError({ code: "no_key" }) };

  if (intent === "test") {
    try {
      const a = await createClient({ apiKey: key, maxRetries: 1, timeoutMs: 8000 }).parse(SAMPLE);
      return a.ok && a.level !== null
        ? { ok: true, message: `接続できました。サンプルの住所は L${a.level}（${LEVEL_NAME_JA[a.level]}）でした。` }
        : { ok: false, message: "接続できましたが、サンプルの住所を解析できませんでした。" };
    } catch (e) {
      return { ok: false, message: e && typeof e === "object" && "code" in e ? describeError(e as { code: ErrorCode }) : "接続できませんでした。" };
    }
  }

  const rps = Math.floor(Number(f.get("rps")));
  const reviewBelow = Number(f.get("reviewBelow"));
  if (!(rps >= 1 && rps <= 100)) return { ok: false, message: "1秒あたりのリクエスト数は、1から100の間で入力してください。" };
  if (![3, 4, 5].includes(reviewBelow)) return { ok: false, message: "「要確認」の基準が正しくありません。" };
  await saveSettings(session.shop, { rps, reviewBelow: reviewBelow as Level, autoTag: f.get("autoTag") === "true", writeMetafields: f.get("writeMetafields") === "true" }, typed || undefined);

  // the metafield definitions make the values visible on the order page; a definition that already exists is not an error
  for (const m of METAFIELDS) {
    try {
      await admin.graphql(DEFINITION_CREATE, { variables: { definition: { name: DEFINITION_NAMES[m.id], namespace: NAMESPACE, key: m.id, type: m.type, ownerType: "ORDER" } } });
    } catch {
      /* best effort */
    }
  }
  return { ok: true, message: "保存しました。" };
};

export default function Settings() {
  const d = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const [apiKey, setApiKey] = useState("");
  const [rps, setRps] = useState(String(d.rps));
  const [review, setReview] = useState(String(d.reviewBelow));
  const [autoTag, setAutoTag] = useState(d.autoTag);
  const [meta, setMeta] = useState(d.writeMetafields);
  const busy = ["loading", "submitting"].includes(fetcher.state);

  useEffect(() => {
    if (fetcher.data?.ok) shopify.toast.show(fetcher.data.message);
  }, [fetcher.data, shopify]);

  const send = (intent: "save" | "test") =>
    fetcher.submit({ intent, apiKey, rps, reviewBelow: review, autoTag: String(autoTag), writeMetafields: String(meta) }, { method: "POST" });

  return (
    <s-page heading="Zorynto Kiten 住所整形">
      <s-button slot="primary-action" onClick={() => send("save")} {...(busy ? { loading: true } : {})}>
        保存
      </s-button>

      {d.lastError && (
        <s-banner tone="critical" heading="直近のエラー">
          {d.lastError}
        </s-banner>
      )}
      {fetcher.data && !fetcher.data.ok && <s-banner tone="critical">{fetcher.data.message}</s-banner>}

      <s-section heading="接続">
        <s-stack direction="block" gap="base">
          <s-password-field
            label="APIキー"
            value={apiKey}
            placeholder={d.keyStored ? "設定済みです。変えるときだけ入力してください" : "kiten_ で始まる文字列"}
            onInput={(e: any) => setApiKey(e.currentTarget.value)}
          />
          <s-number-field label="1秒あたりのリクエスト数の上限" value={rps} min={1} max={100} details="ご契約のプランの上限（料金ページ）に合わせてください。" onInput={(e: any) => setRps(e.currentTarget.value)} />
          <s-stack direction="inline" gap="base">
            <s-button variant="secondary" onClick={() => send("test")} {...(busy ? { loading: true } : {})}>
              接続を確かめる
            </s-button>
          </s-stack>
          <s-text color="subdued">「接続を確かめる」は、サンプルの住所1件を送ります（1回分の利用です）。</s-text>
        </s-stack>
      </s-section>

      <s-section heading="動き">
        <s-stack direction="block" gap="base">
          <s-checkbox label="確認の結果を、タグで知らせる（kiten-ok / kiten-check）" checked={autoTag} onChange={(e: any) => setAutoTag(e.currentTarget.checked)} />
          <s-checkbox label="結果を、注文のメタフィールドに書き込む" checked={meta} onChange={(e: any) => setMeta(e.currentTarget.checked)} />
          <s-select label="「要確認」の基準" value={review} onChange={(e: any) => setReview(e.currentTarget.value)}>
            <s-option value="5">L5 だけを確認済みとする</s-option>
            <s-option value="4">L4 以上を確認済みとする（標準）</s-option>
            <s-option value="3">L3 以上を確認済みとする</s-option>
          </s-select>
        </s-stack>
      </s-section>

      <s-section slot="aside" heading="このアプリのこと">
        <s-unordered-list>
          <s-list-item>対象は、設定のあとに入った新しい注文です。</s-list-item>
          <s-list-item>配送先が日本の注文だけを、確認します。</s-list-item>
          <s-list-item>注文1件につき、API を1回使います。</s-list-item>
          <s-list-item>住所・氏名・注文の内容は、このアプリに保存しません。</s-list-item>
          <s-list-item>確認が必要な注文は、「要確認の注文」で見られます。</s-list-item>
        </s-unordered-list>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
