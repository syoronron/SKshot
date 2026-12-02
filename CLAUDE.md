# SKshot

TypeScript / Node.js プロジェクト。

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
| `.claude/skills/` | スキル |
| `.mcp.json` | プロジェクト共有 MCP サーバ |
| `CLAUDE.local.md` | 個人用メモリ（git 管理外） |
