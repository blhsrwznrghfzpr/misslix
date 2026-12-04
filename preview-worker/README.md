# MissLIX の公開

リポジトリ直下の `wrangler.jsonc` で、単一の Cloudflare Worker `misslix` を設定します。画面と PWA は `dist/` の静的アセット、同じオリジンの `GET /preview` は各アカウントの Misskey に問い合わせる経路です。

1. 自動公開には GitHub リポジトリの Actions secrets に `CLOUDFLARE_ACCOUNT_ID` と Workers のデプロイ権限を持つ `CLOUDFLARE_API_TOKEN` を設定します。`main` への push または手動実行でアプリとプレビュー処理が一緒に公開されます。ローカルでは認証済みの状態で `pnpm install --frozen-lockfile`、`pnpm run deploy` を実行できます。
2. Wrangler が表示した Worker の URL を開きます。リンクを含むノートでは `/preview` に受信元アカウントの登録先を渡し、タイトルと説明文を表示します。CW は展開後に取得します。

ローカルで両方を試すには `pnpm build` の後に `pnpm dlx wrangler@4.171.0 dev` を実行します。Worker のテストは `node --test preview-worker/index.test.mjs` です。

アカウントを追加すると、その登録先の公開 HTTPS ドメイン（標準ポート 443）の `/url` が自動的に使われます。サーバーごとの Worker 設定は不要です。IP アドレスやローカルホスト名は対象外です。取得できないときは本文のリンクから開けます。
