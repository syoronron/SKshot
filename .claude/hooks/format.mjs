#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): 編集されたファイルを Prettier / ESLint で整形する。
// プロジェクトに未導入のツールは黙ってスキップする。失敗しても作業は止めない。
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const filePath = input?.tool_input?.file_path ?? "";
if (!filePath || !existsSync(filePath)) process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const bin = (name) => path.join(projectDir, "node_modules", ".bin", name);

const prettierExts = /\.(ts|tsx|js|jsx|mjs|cjs|json|css|scss|md|html|ya?ml)$/;
const eslintExts = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

if (prettierExts.test(filePath) && existsSync(bin("prettier"))) {
  spawnSync(bin("prettier"), ["--write", "--log-level", "warn", filePath], { stdio: "ignore" });
}
if (eslintExts.test(filePath) && existsSync(bin("eslint"))) {
  const r = spawnSync(bin("eslint"), ["--fix", filePath], { encoding: "utf8" });
  if (r.status && r.stdout) {
    // 残った lint エラーを Claude にフィードバック（ブロックはしない）
    console.log(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: `ESLint の未解決エラー (${filePath}):\n${r.stdout.slice(0, 4000)}`,
      },
    }));
  }
}
process.exit(0);
