// 文字の読み取り（Tesseract.js）に使うファイルを public/ocr/ に置く。
// 外部の CDN に頼らず、SKshot 自身から配るため。npm run dev / build の前に自動で動く。
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const out = path.join("public", "ocr");
const nm = "node_modules";
const files = [
  [`${nm}/tesseract.js/dist/worker.min.js`, `${out}/worker.min.js`],
  // 読み取りは LSTM のみ（OEM 1）。端末の対応に合わせて3種類から自動で選ばれる
  [`${nm}/tesseract.js-core/tesseract-core-lstm.wasm.js`, `${out}/core/tesseract-core-lstm.wasm.js`],
  [`${nm}/tesseract.js-core/tesseract-core-simd-lstm.wasm.js`, `${out}/core/tesseract-core-simd-lstm.wasm.js`],
  [`${nm}/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js`, `${out}/core/tesseract-core-relaxedsimd-lstm.wasm.js`],
  // 辞書は軽い版（best_int）
  [`${nm}/@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz`, `${out}/lang/jpn.traineddata.gz`],
  [`${nm}/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz`, `${out}/lang/eng.traineddata.gz`],
];

for (const [from, to] of files) {
  if (!existsSync(from)) throw new Error(`見つかりません: ${from}（npm install を実行してください）`);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
}
console.log(`OCR assets copied to ${out}/`);
