<p align="center">
  <img src="./assets/banner.svg" alt="Zorynto Kiten Shopify アプリ" width="100%" />
</p>

<p align="center">
  <a href="https://zorynto.com/addons/shopify">Shopify アプリ詳細</a> ·
  <a href="https://zorynto.com/docs/guides/shopify-app">導入ガイド</a> ·
  <a href="https://app.zorynto.com/signup">無料 API キー取得</a>
</p>

## 概要

Shopify の新規注文（`orders/create`）を受け取り、配送先が日本の注文のみ **[Zorynto Kiten API](https://zorynto.com/models/kiten)** で検証してタグ（`kiten-ok` / `kiten-check`）とメタフィールド（`zorynto_kiten`）を自動付与するカスタムアプリ（Beta）です。

<p align="center">
  <img src="./assets/flow.svg" alt="Shopify アプリ処理フロー" width="100%" />
</p>

## 動作の流れ

1. 新規注文が入ると Shopify から `orders/create` Webhook が届きます。
2. 配送先が日本以外の注文は送信せずスキップします（API 利用回数も消費しません）。
3. 都道府県名・住所・建物名を 1 行の日本語住所へ組み立てて Kiten API で検証します。
4. 検証レベルに応じて `kiten-ok` または `kiten-check` タグを付与し、詳細をメタフィールドへ保存します。
5. 管理画面の「要確認の注文」一覧から `kiten-check` の注文を抽出し、出荷前に修正できます。

## プライバシー設計

本アプリは **顧客の住所・氏名・注文内容をデータベースに保存しません**。保存するのはストアごとの暗号化済み API キーと判定しきい値の設定のみです。

## セットアップ（開発・カスタム配布）

### 前提

- Shopify パートナーアカウントおよび Shopify CLI（`npm install -g @shopify/cli`）
- Node.js 22.12 以上
- 注文の配送先住所を読み取るため、Shopify パートナー管理画面で「保護された顧客データ（Protected Customer Data）」のアクセス権限を設定してください。

### 起動手順

```bash
git clone https://github.com/zorynto/kiten-shopify.git
cd kiten-shopify
npm install
cp .env.example .env   # ENCRYPTION_KEY を設定（openssl rand -base64 32）
npm run config:link
npm run dev
```

### コアロジックの自動テスト

Shopify CLI を入れずに注文検証ロジックのみテストすることも可能です。

```bash
npm run test:lib
```

## 本番運用の注意点

- 必須環境変数: `ENCRYPTION_KEY`・`SHOPIFY_API_KEY`・`SHOPIFY_API_SECRET`・`SHOPIFY_APP_URL`・`SCOPES`
- 既定の Prisma 設定は単一サーバー向けの SQLite です。複数台構成では PostgreSQL 等へ変更してください（`prisma/schema.prisma`）。
- `ENCRYPTION_KEY` を紛失すると全ストアの API キー再登録が必要になります。安全にバックアップしてください。

## 関連リンク

- [Shopify アプリ紹介ページ](https://zorynto.com/addons/shopify)
- [EC フォームでの入力時チェックには kiten-widget](https://github.com/zorynto/kiten-widget)
- [その他の Zorynto 公式アドオン](https://github.com/zorynto)

## ライセンス

[MIT License](./LICENSE)（Shopify アプリテンプレート部分は [LICENSE-SHOPIFY-TEMPLATE.md](./LICENSE-SHOPIFY-TEMPLATE.md) に従います）
