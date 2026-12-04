# MissLIX プレビュー用 Worker

Pages は静的ファイルを配信し、この Worker はカラムのアカウントが登録されている Misskey の公開 `GET /url` を呼びます。表示するのは指定版と同じタイトル・説明です。本文表示時に自動取得するため、投稿中の URL は Worker とそのインスタンスに渡ります。CW は展開後に取得します。

1. `preview-worker/wrangler.jsonc` の `APP_ORIGIN` に Pages のオリジン、`MISSKEY_ORIGINS` に使用する全アカウントの HTTPS オリジンを列挙します（末尾スラッシュなし）。初期値には `https://misskey.grid-space.io` が入っています。新しい登録先を使う場合は追加して Worker を再デプロイします。
2. Cloudflare の自分のアカウントで、リポジトリ直下から `npx wrangler@4 deploy --config preview-worker/wrangler.jsonc` を実行します。レート制限は接続元 IP ごとに毎分120件、Cloudflare の拠点単位です。
3. GitHub の Settings → Secrets and variables → Actions → Variables に `VITE_PREVIEW_WORKER_ORIGIN` を作成し、デプロイ時に表示された Worker の HTTPS オリジンを設定します。その後 Pages を再ビルドします。この値は公開 URL であり、トークンは不要です。
4. 通常・統合カラムでリンクを含むノートを開き、ブラウザの Network で `/preview` の `instance` が受信元アカウントの登録先と一致することを確認できます。未設定・未許可・取得失敗時は本文のリンクが残ります。

Worker のテストはリポジトリ直下で `node --test preview-worker/index.test.mjs` を実行します。
