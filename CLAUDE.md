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

- 個人向けのスクショ保存・管理・リマインド PWA。
- `server/`：Hono + Node 標準の `node:sqlite`。画像は `data/uploads/`、DB は `data/skshot.db`（`DATA_DIR` で変更可）。
  - 30秒ごとに期限の来たリマインドを Web プッシュで送り、ゴミ箱で30日を過ぎた画像を消す（`scheduler.ts`）。
  - VAPID 鍵は初回起動時に生成して DB に保存。
- `src/`：React + Vite。スワイプ削除は `SwipeRow.tsx`、判定や日時計算・グラフの集計は `logic.ts`、グラフは `Charts.tsx`。
  - デザインの方針は `docs/design-phases.md`。
  - `demoApi.ts`：サーバーなしで動くデモ版の保存先（IndexedDB）。`npm run build:demo` で `dist-artifact/skshot.html`（Claude Artifact 用の1枚の HTML）を作る。
- `public/`：PWA の manifest（共有メニューからの保存 = Share Target）、Service Worker（`sw.js`）、アイコン。
- ログインはまだない。1人用なので、外部に公開しないこと。
- `event/`：リリース記念イベント「スクショ大掃除カフェ」の特設サイト（デモ）。
  - `index.html` は Claude の Artifact 用（`<html>` や `<head>` を書かない形式）。静的ホスティングでは `bash event/build.sh` で `event/dist/` に組み立てる。
  - `img/` の写真は Canva のポスターから切り出した素材。リポジトリは非公開のままにする。
  - 日時・会場・料金・残席はすべて仮の値。フォームはどこにも送信しない。

## コマンド

- 依存インストール: `npm ci`
- 開発: `npm run dev`（API :8787 と Vite :5173 を同時に起動。ブラウザは :5173）
- ビルド: `npm run build` → 本番起動: `npm start`（:8787 で API と `dist/` を配信）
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
3. 完了前に `npx tsc --noEmit` と `npm test` を通す。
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
