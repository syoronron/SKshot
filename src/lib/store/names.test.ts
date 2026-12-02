import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUCKET, SUBSCRIPTIONS, TABLE } from "./supabase";

// 同じ Supabase プロジェクトに Zicci と同居するため、名前は必ず skshot 付き
const sql = readFileSync(
  new URL("../../../supabase/migrations/20261202000000_init.sql", import.meta.url),
  "utf8",
);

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
