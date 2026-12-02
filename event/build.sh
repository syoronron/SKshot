#!/usr/bin/env bash
# Static hosting build: wraps index.html (written for Claude Artifacts) into a full HTML document in dist/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist
cp -r img dist/
{
  cat <<'HEAD'
<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="スクショ保存・管理・リマインドのサービス「スクショップ」リリース記念。倉庫カフェで、たまったスクショをコーヒー片手に片づける90分のイベント。">
<meta property="og:title" content="スクショ大掃除カフェ | SKshop">
<meta property="og:description" content="カメラロールのスクショ、コーヒー1杯ぶんの時間で片づけよう。2027.1.23–24">
<meta property="og:type" content="website">
<meta property="og:image" content="img/cafe.webp">
<meta name="theme-color" content="#F6EFE5">
<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}[hidden]{display:none!important}</style>
</head>
<body>
HEAD
  cat index.html
  printf '\n</body>\n</html>\n'
} > dist/index.html
echo "built dist/ ($(ls dist/img | wc -l) images)"
