import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUCKET, SUBSCRIPTIONS, TABLE } from "./supabase";

// 同じ Supabase プロジェクトに Zicci と同居するため、名前は必ず skshot 付き
// supabase/migrations の SQL をすべて読む
const dir = new URL("../../../supabase/migrations/", import.meta.url);
const sql = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .map((f) => readFileSync(new URL(f, dir), "utf8"))
  .join("\n");

describe("Supabase の名前", () => {
  it("表・画像置き場はすべて skshot 付き", () => {
    for (const name of [TABLE, SUBSCRIPTIONS, BUCKET]) expect(name).toMatch(/^skshot[_-]/);
  });
  it("コードと SQL の名前がそろっている", () => {
    expect(sql).toContain(`public.${TABLE} (`);
    expect(sql).toContain(`public.${SUBSCRIPTIONS} (`);
    expect(sql).toContain(`'${BUCKET}', '${BUCKET}'`);
  });
  it("SQL は skshot 付き以外の表を作らない・変えない", () => {
    const tables = [
      ...sql.matchAll(/(?:create table if not exists|alter table|on) public\.(\w+)/g),
    ].map((m) => m[1]);
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) expect(t).toMatch(/^skshot_/);
  });
});
