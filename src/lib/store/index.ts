import "server-only";

import path from "node:path";
import { isHosted, readSupabaseSettings } from "../config";
import { createSupabaseStore } from "./supabase";
import type { Store } from "./types";

export type { ScreenshotRow, Store } from "./types";

/**
 * 保存先を選ぶ。
 * - Supabase の設定があれば Supabase（本番）
 * - なければ、手元でだけ SQLite とファイル（data/ フォルダ）。Vercel 上では使わない
 */
let cached: { key: string; store: Store } | null = null;

export async function getStore(): Promise<Store | null> {
  const settings = readSupabaseSettings();
  const key = settings ? `supabase:${settings.url}` : "local";
  if (cached?.key === key) return cached.store;

  let store: Store | null = null;
  if (settings) {
    store = createSupabaseStore(settings);
  } else if (!isHosted()) {
    const { DatabaseSync } = await import("node:sqlite");
    const { createLocalStore } = await import("./local");
    store = createLocalStore(
      process.env.DATA_DIR || /* turbopackIgnore: true */ path.join(process.cwd(), "data"),
      DatabaseSync,
    );
  }
  if (store) cached = { key, store };
  return store;
}
