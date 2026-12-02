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

## コマンド

- 依存インストール: `npm ci`
- 開発サーバ: `npm run dev`
- ビルド: `npm run build`
- 型チェック: `npx tsc --noEmit`
- Lint: `npm run lint`（自動修正: `npx eslint --fix <file>`）
- テスト: `npm test`（単一ファイル: `npx vitest run <path>`）

※ `package.json` 作成後、実際のスクリプト名に合わせてこの節を更新すること。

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
