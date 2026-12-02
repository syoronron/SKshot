#!/usr/bin/env bash
# statusLine: モデル名 / ディレクトリ / git ブランチ を表示する。
input=$(cat)
model=$(printf '%s' "$input" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);process.stdout.write(j.model?.display_name??"")}catch{}})')
dir=$(basename "${CLAUDE_PROJECT_DIR:-$PWD}")
branch=$(git -C "${CLAUDE_PROJECT_DIR:-$PWD}" branch --show-current 2>/dev/null)
printf '[%s] %s%s' "$model" "$dir" "${branch:+ ($branch)}"
