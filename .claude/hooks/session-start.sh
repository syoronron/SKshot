#!/usr/bin/env bash
# SessionStart: 依存関係が未インストールなら入れる。stdout は Claude のコンテキストに追加される。
set -euo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(pwd)}"

if [ -f package.json ] && [ ! -d node_modules ]; then
  if [ -f package-lock.json ]; then npm ci --no-audit --no-fund >&2; else npm install --no-audit --no-fund >&2; fi
fi

echo "branch: $(git branch --show-current 2>/dev/null || echo '-')"
echo "uncommitted changes: $(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')"
