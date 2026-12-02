// デモ版（サーバーなし）をビルドし、1枚の HTML（Claude Artifact 用の形式）にまとめる。
// 出力: dist-artifact/skshot.html
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

execSync("npx vite build --outDir dist-demo --emptyOutDir", {
  stdio: "inherit",
  env: { ...process.env, VITE_DEMO: "1" },
});

const assets = path.join("dist-demo", "assets");
const files = readdirSync(assets);
const read = (ext) =>
  files
    .filter((f) => f.endsWith(ext))
    .map((f) => readFileSync(path.join(assets, f), "utf8"))
    .join("\n");
const css = read(".css");
const js = read(".js").replace(/<\/script/gi, "<\\/script");

const html = `<title>スクショップ</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap">
<style>${css}</style>
<div id="root"></div>
<script type="module">${js}</script>
`;
mkdirSync("dist-artifact", { recursive: true });
writeFileSync("dist-artifact/skshot.html", html);
console.log(`dist-artifact/skshot.html (${(html.length / 1024).toFixed(0)} KB)`);
