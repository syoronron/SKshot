# SKshot

TypeScript / Node.js プロジェクト。

## 答え方
- 日本語で答える。
- Cavemanモードで答える。短い文、前置きなし、答えやコードを先に書く。
  - プラグイン caveman が入っていれば `/caveman:caveman` の指示に従う。
  - 「普通に答えて」と言われたら通常の答え方に戻す。

## コードを書くとき
- Karpathy guidelines に従う（プラグイン Agent Protocols のスキル `agent-protocols:karpathy-guidelines`）。
  - 作り込みすぎない。頼まれた範囲だけを変える。
  - 前提が不確かなら、先に言う。
  - 「何ができたら完成か」を確かめられる形で決めてから作る。

## セッションの終わり
- 「続きはまた今度」「今日はここまで」などと言われたら、handoff で作業内容を保存する（プラグイン handoff のスキル `handoff:save`）。
- 保存したものはコミットして push する。クラウド環境はセッションが終わると消えるため。

## 構成

- 個人向けのスクショ保存・管理・リマインド。Next.js 16（App Router）＋ Supabase ＋ Vercel で独自のURLに公開する。公開手順は README.md。
- 他のリポジトリ（Zicci など）のコードや見た目は流用しない。
- Next.js 16 は学習データと違う点がある。新しい API を使う前に `node_modules/next/dist/docs/` を読む（例：middleware は proxy.ts に改名）。
- `src/app/`：画面と API（ルートハンドラー）。ログインが必要なものは `src/proxy.ts` と各ハンドラーの両方で確かめる。
- `src/lib/store/`：保存先。Supabase の設定があれば `supabase.ts`、なければ手元でだけ `local.ts`（SQLite ＋ data/）。Vercel 上では手元用を使わない。
- `src/lib/reminders.ts`：期限の来たリマインドの送信とゴミ箱（30日）の掃除。`/api/cron/reminders` から呼ぶ（Supabase の pg_cron が1分ごと、Vercel Cron が1日1回）。
- `src/lib/session.ts`：ログイン（APP_PASSWORD を鍵にした署名つき Cookie、90日）。`config.ts`：環境変数の読み取りと /setup の点検。
- Supabase は Zicci と同じプロジェクトに同居（無料プランは2プロジェクトまで）。表・バケット・定期実行・Vault の名前は必ず `skshot` 付きにし、他のアプリの表には触らない（`src/lib/store/names.test.ts` で確認）。
- `supabase/migrations/`：表と非公開バケット。`supabase/schedule.sql`：定期実行の登録（公開URLと CRON_SECRET は Vault に置く）。
- スクショの検知：Web アプリは撮影の瞬間を知れない。iPhone はショートカットから `/api/shortcut/upload`（Bearer SHORTCUT_TOKEN、画像の種類は中身で判定）、PC・Android はコピー中の画像を `src/components/clipboard-offer.tsx` のバナーで提案。
- 要約：AI・有料 API は使わない（ユーザーの指示）。ブラウザで Tesseract.js が文字を読み取り（`src/lib/ocr.ts`、部品は `scripts/copy-ocr-assets.mjs` が `public/ocr/` に置く）、`src/lib/summarize.ts` のルールで要約して保存する。未要約のものは画面を開いたときに1枚ずつ処理する。
- `public/sw.js`：プッシュ通知と、共有メニューの画像の受け取り（Cache に預けて画面側で保存）。
- 環境変数の見本は `env.example`（`.env.*` はフックで保護しているため、この名前にしている）。
- デザインの方針は `docs/design-phases.md`（業務用プレゼン資料風）。

## コマンド

- 依存インストール: `npm ci`
- 開発: `npm run dev`（http://localhost:3000。`.env.local` に APP_PASSWORD と CRON_SECRET が必要）
- ビルド: `npm run build` → 起動: `npm start`
- 型チェック: `npm run typecheck`
- Lint: `npm run lint`
- テスト: `npm test`（単一ファイル: `npx vitest run <path>`）
- プッシュ通知は HTTPS か localhost でしか動かない。iPhone はホーム画面に追加した PWA のみ。

## コーディング規約

- TypeScript は `strict` 前提。`any` は使わず `unknown` + 型ガードで扱う。
- ES Modules (`import`/`export`) を使用。CommonJS は使わない。
- 関数・変数は camelCase、型・クラスは PascalCase、定数は UPPER_SNAKE_CASE。
- 整形は Prettier に任せる（編集後に PostToolUse フックで自動実行される）。

## ワークフロー

1. 変更前に関連コードとテストを読む。
2. 変更は小さく。ロジック変更にはテストを追加・更新する。
3. 完了前に `npm run typecheck`・`npm run lint`・`npm test`・`npm run build` を通す。
4. コミットメッセージは Conventional Commits（`feat:`, `fix:`, `chore:` …）。

## 禁止事項

- `.env*`・秘密鍵・ロックファイルの直接編集（フックでブロック）。
- force push、`main`/`master` への直接 push、`git reset --hard`。
- 秘密情報をコード・ログ・コミットに含めること。

## Claude Code 設定の構成

| パス | 内容 |
| --- | --- |
| `.claude/settings.json` | 共有設定（権限・フック・ステータスライン） |
| `.claude/settings.local.json` | 個人設定（git 管理外） |
| `.claude/hooks/` | フックスクリプト |
| `.claude/commands/` | カスタムスラッシュコマンド |
| `.claude/agents/` | サブエージェント定義 |
| `.claude/skills/new-feature/` | 新機能追加の標準手順スキル |
| `.claude/skills/natural-slides/` | 日本語スライド作成スキル（[yoshitakagiii/natural-slides](https://github.com/yoshitakagiii/natural-slides) v1.1.0, MIT）。ブランド設定を決めたら同フォルダに `brand.md` として保存し、コミットする |
| `.mcp.json` | プロジェクト共有 MCP サーバ |
| `CLAUDE.local.md` | 個人用メモリ（git 管理外） |
