# MissLIX の公開

リポジトリ直下の `wrangler.jsonc` で、単一の Cloudflare Worker `misslix` を設定します。画面と PWA は `dist/` の静的アセット、同じオリジンの `GET /preview` は各アカウントの Misskey に問い合わせる経路です。

## Workers Builds の設定

この構成を `main` に反映してから、Cloudflare の Workers & Pages で GitHub リポジトリ `blhsrwznrghfzpr/misslix` を接続します。既存の Worker を使う場合は、その Worker の Settings → Build から接続します。

| 項目 | 設定値 |
|---|---|
| Worker 名 | `misslix` |
| 本番ブランチ | `main` |
| ルートディレクトリ | リポジトリ直下 |
| ビルドコマンド | `node --test preview-worker/index.test.mjs && pnpm build` |
| デプロイコマンド | `pnpm dlx wrangler@4.171.0 deploy` |
| ビルド環境変数 | `NODE_VERSION=24`、`PNPM_VERSION=10.33.2` |

Cloudflare 側でビルド用 API トークンを作成または選択します。接続後は `main` の更新に合わせて Cloudflare がテストとビルドを実行し、成功すると画面とプレビュー API を一緒に公開します。[Workers Builds の設定](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

公開後は Cloudflare が表示する Worker の URL を開きます。各 URL の「プレビューを表示」を押したときだけ、受信元アカウントの登録先を使ってタイトルと説明文を取得します。CW を展開すると、同じボタンが表示されます。

ローカルで両方を試すには `pnpm build` の後に `pnpm dlx wrangler@4.171.0 dev` を実行します。Worker のテストは `node --test preview-worker/index.test.mjs` です。

アカウントを追加すると、その登録先の公開 HTTPS ドメイン（標準ポート 443）の `/url` が自動的に使われます。サーバーごとの Worker 設定は不要です。IP アドレスやローカルホスト名は対象外です。取得できないときは本文のリンクから開けます。
