#!/usr/bin/env node
// PreToolUse (Edit|Write|MultiEdit): 機密ファイル・自動生成ファイルへの書き込みをブロックする。
// exit 2 + stderr でブロック理由を Claude に返す。
import { readFileSync } from "node:fs";
import path from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const filePath = input?.tool_input?.file_path ?? "";
if (!filePath) process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const rel = path.relative(projectDir, path.resolve(projectDir, filePath));
const base = path.basename(rel);

const rules = [
  [/^\.env(\..*)?$/, "環境変数ファイル (.env*) は編集禁止です"],
  [/\.(pem|key)$/, "秘密鍵ファイルは編集禁止です"],
  [/^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/, "ロックファイルは直接編集せず npm コマンドで更新してください"],
];
for (const [re, reason] of rules) {
  if (re.test(base)) {
    console.error(`[protect-files] ${rel}: ${reason}`);
    process.exit(2);
  }
}

const blockedDirs = [".git", "node_modules", "dist", "build", "secrets"];
const first = rel.split(path.sep)[0];
if (blockedDirs.includes(first)) {
  console.error(`[protect-files] ${rel}: ${first}/ 配下は編集禁止です`);
  process.exit(2);
}
process.exit(0);
