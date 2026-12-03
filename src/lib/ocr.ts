// ブラウザの中で画像の文字を読み取る（Tesseract.js）。サーバーや有料の API は使わない。
// 読み取りの部品は SKshot 自身から配る（public/ocr/。scripts/copy-ocr-assets.mjs が置く）。
import type { Worker } from "tesseract.js";

let worker: Promise<Worker> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
const IDLE_MS = 60_000;

function getWorker(): Promise<Worker> {
  worker ??= import("tesseract.js")
    .then(({ createWorker }) =>
      createWorker(["jpn", "eng"], 1, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/core",
        langPath: "/ocr/lang",
        gzip: true,
      }),
    )
    .catch((e: unknown) => {
      worker = null; // 次の機会にもう一度作る
      throw e;
    });
  return worker;
}

/** 画像の文字を読み取る。しばらく使わなければ読み取りの部品を片づけて、メモリを空ける */
export async function readTextFromImage(image: Blob): Promise<string> {
  clearTimeout(idleTimer);
  const w = await getWorker();
  try {
    const { data } = await w.recognize(image);
    return data.text ?? "";
  } finally {
    idleTimer = setTimeout(() => {
      const current = worker;
      worker = null;
      void current?.then((x) => x.terminate()).catch(() => {});
    }, IDLE_MS);
  }
}
