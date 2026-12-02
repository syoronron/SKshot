#!/usr/bin/env node
// PreToolUse (Bash): 破壊的・危険なコマンドをブロックする（permissions.deny の補強）。
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
const cmd = String(input?.tool_input?.command ?? "");

const rules = [
  [/\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(\/|~|\$HOME)(\s|$)/i, "ルート/ホームの再帰削除は禁止です"],
  [/\bgit\s+push\b.*\s(--force|-f)(\s|$)/, "force push は禁止です"],
  [/\bgit\s+push\b.*\b(main|master)\b/, "main/master への直接 push は禁止です"],
  [/\bgit\s+reset\s+--hard\b/, "git reset --hard は禁止です"],
  [/\b(cat|less|head|tail)\s+[^|;&]*\.env\b/, ".env の内容表示は禁止です"],
  [/\bcurl\b[^|]*\|\s*(ba)?sh\b/, "curl | sh 形式の実行は禁止です"],
];
for (const [re, reason] of rules) {
  if (re.test(cmd)) {
    console.error(`[guard-bash] ブロック: ${reason}\n  command: ${cmd}`);
    process.exit(2);
  }
}
process.exit(0);
