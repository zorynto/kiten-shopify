import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>Zorynto Kiten 住所整形</h1>
        <p className={styles.text}>
          新しい注文の配送先住所を Kiten で確認し、注文にタグと結果を付けます。
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>ストアのドメイン</span>
              <input className={styles.input} type="text" name="shop" />
              <span>例：my-shop-domain.myshopify.com</span>
            </label>
            <button className={styles.button} type="submit">
              ログイン
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>住所を確認します</strong>。新しい注文の配送先を分解・検証し、確認が必要な注文に「kiten-check」のタグを付けます。
          </li>
          <li>
            <strong>結果を残します</strong>。正規化した住所・検証レベル・座標を、注文のメタフィールドに書き込みます。
          </li>
          <li>
            <strong>住所を保存しません</strong>。このアプリは、住所・氏名・注文の内容を保存しません。
          </li>
        </ul>
      </div>
    </div>
  );
}
