// サーバーなしで動くデモ用の保存先。データはこのブラウザの IndexedDB にだけ残る。
import type { Screenshot, View } from "./api.ts";

type Rec = Omit<Screenshot, "url"> & { blob: Blob; deletedAt: number | null };

const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_BYTES = 20 * 1024 * 1024;
const DB_NAME = "skshot-demo";
const STORE = "items";

/** IndexedDB が使えない環境（プライベートモードなど）ではメモリに置く */
function openStore() {
  const mem = new Map<string, Rec>();
  const dbp = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
    const db = await dbp;
    if (!db) return null;
    return new Promise<T>((resolve, reject) => {
      const r = fn(db.transaction(STORE, mode).objectStore(STORE));
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  };
  return {
    async all(): Promise<Rec[]> {
      return (await tx<Rec[]>("readonly", (s) => s.getAll())) ?? [...mem.values()];
    },
    async put(rec: Rec) {
      if ((await tx("readwrite", (s) => s.put(rec))) === null) mem.set(rec.id, rec);
    },
  };
}

let opened: ReturnType<typeof openStore> | null = null;
const store = {
  all: () => (opened ??= openStore()).all(),
  put: (r: Rec) => (opened ??= openStore()).put(r),
};
const urls = new Map<string, string>();
const toDto = (r: Rec): Screenshot => {
  if (!urls.has(r.id)) urls.set(r.id, URL.createObjectURL(r.blob));
  return {
    id: r.id,
    url: urls.get(r.id)!,
    mime: r.mime,
    size: r.size,
    memo: r.memo,
    createdAt: r.createdAt,
    remindAt: r.remindAt,
    remindedAt: r.remindedAt,
  };
};

async function find(id: string) {
  const r = (await store.all()).find((x) => x.id === id);
  if (!r) throw new Error("not found");
  return r;
}

/** サンプル画像（スマホのスクショ風の四角形）を描く */
function sampleImage(bg: string, title: string, lines: string[]): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = 360;
  c.height = 640;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 360, 640);
  g.fillStyle = bg;
  g.fillRect(0, 0, 360, 220);
  g.fillStyle = "#ffffff";
  g.font = "bold 30px sans-serif";
  g.fillText(title, 24, 130);
  g.fillStyle = "#333333";
  g.font = "20px sans-serif";
  lines.forEach((l, i) => g.fillText(l, 24, 280 + i * 44));
  g.fillStyle = "#e5e7eb";
  for (let i = 0; i < 4; i++) g.fillRect(24, 430 + i * 40, 312 - i * 50, 16);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}

const DAY = 86_400_000;
// 初めて使われたときにだけ、サンプルを入れる
let seeding: Promise<void> | null = null;
const seed = () =>
  (seeding ??= (async () => {
    if ((await store.all()).length > 0) return;
    try {
      if (localStorage.getItem("skshot-demo-seeded")) return;
      localStorage.setItem("skshot-demo-seeded", "1");
    } catch {
      /* 保存できなくても毎回サンプルを出すだけ */
    }
    const now = Date.now();
    const tomorrow9 = new Date(now + DAY);
    tomorrow9.setHours(9, 0, 0, 0);
    const samples: [string, string, string[], string, number, number | null, number | null][] = [
      [
        "#1F3864",
        "ドリンク無料",
        ["カフェのクーポン", "1/31まで有効"],
        "（サンプル）カフェのクーポン 1/31まで",
        0,
        tomorrow9.getTime(),
        null,
      ],
      [
        "#3A63A8",
        "電子チケット",
        ["2/14 17:00 開場", "入場QRコード"],
        "（サンプル）ライブのチケット",
        1,
        now + 3 * DAY,
        null,
      ],
      [
        "#6B7280",
        "無水カレー",
        ["材料 4人分", "玉ねぎ2個・トマト缶"],
        "（サンプル）週末に作るレシピ",
        2,
        null,
        null,
      ],
      [
        "#D9661F",
        "セール告知",
        ["12/1 10:00 開始", "最大50%オフ"],
        "（サンプル）通販のセール",
        4,
        now - DAY,
        now - DAY,
      ],
      [
        "#44546A",
        "駅からの道順",
        ["改札を出て右", "徒歩6分"],
        "（サンプル）打ち合わせ先の地図",
        5,
        null,
        null,
      ],
    ];
    for (const [bg, title, lines, memo, daysAgo, remindAt, remindedAt] of samples) {
      const blob = await sampleImage(bg, title, lines);
      await store.put({
        id: crypto.randomUUID(),
        blob,
        mime: "image/png",
        size: blob.size,
        memo,
        createdAt: now - daysAgo * DAY - 3600_000,
        remindAt,
        remindedAt,
        deletedAt: null,
      });
    }
  })());

// 読み込み→書き戻しが重ならないよう、操作を1つずつ順に実行する
let queue: Promise<unknown> = Promise.resolve();
const serial =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  (...a: A): Promise<R> => {
    const run = queue.then(() => fn(...a));
    queue = run.catch(() => undefined);
    return run;
  };

const ops = {
  async list(view: View): Promise<Screenshot[]> {
    await seed();
    const live = (await store.all()).filter((r) => r.deletedAt === null);
    if (view === "reminders")
      return live
        .filter((r) => r.remindAt !== null)
        .sort((a, b) => a.remindAt! - b.remindAt!)
        .map(toDto);
    return live.sort((a, b) => b.createdAt - a.createdAt).map(toDto);
  },

  async upload(files: File[]) {
    const saved: Screenshot[] = [];
    const rejected: string[] = [];
    for (const f of files) {
      if (!ALLOWED.has(f.type) || f.size === 0 || f.size > MAX_BYTES) {
        rejected.push(f.name);
        continue;
      }
      const rec: Rec = {
        id: crypto.randomUUID(),
        blob: f,
        mime: f.type,
        size: f.size,
        memo: "",
        createdAt: Date.now(),
        remindAt: null,
        remindedAt: null,
        deletedAt: null,
      };
      await store.put(rec);
      saved.push(toDto(rec));
    }
    return { saved, rejected };
  },

  async update(id: string, patch: { memo?: string; remindAt?: number | null }) {
    const r = await find(id);
    if (patch.memo !== undefined) r.memo = patch.memo.slice(0, 2000);
    if (patch.remindAt !== undefined) {
      r.remindAt = patch.remindAt;
      r.remindedAt = null;
    }
    await store.put(r);
    return toDto(r);
  },

  async remove(id: string) {
    const r = await find(id);
    r.deletedAt = Date.now();
    await store.put(r);
  },

  async restore(id: string) {
    const r = await find(id);
    r.deletedAt = null;
    await store.put(r);
  },

  /** 期限が来たリマインドを通知済みにして返す（デモではアプリ内の表示で知らせる） */
  async tick(now: number): Promise<Screenshot[]> {
    await seed();
    const due = (await store.all()).filter(
      (r) =>
        r.deletedAt === null && r.remindAt !== null && r.remindAt <= now && r.remindedAt === null,
    );
    for (const r of due) {
      r.remindedAt = now;
      await store.put(r);
    }
    return due.map(toDto);
  },
};

export const demoApi = {
  list: serial(ops.list),
  upload: serial(ops.upload),
  update: serial(ops.update),
  remove: serial(ops.remove),
  restore: serial(ops.restore),
  tick: serial(ops.tick),
};
