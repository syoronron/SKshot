-- =====================================================================
-- SKshot：表と画像の保存場所
-- Supabase の SQL Editor に貼り付けて「Run」。何回実行しても大丈夫です。
--
-- 名前はすべて skshot_ / skshot- 付きなので、他のアプリ（Zicci など）と
-- 同じプロジェクトに同居できます。他のアプリの表には一切触りません。
-- =====================================================================

-- 保存したスクショ（画像そのものは Storage の skshot-screenshots バケットに、id と同じ名前で置く）
create table if not exists public.skshot_screenshots (
  id          uuid primary key,
  mime        text not null check (mime in ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  size        integer not null check (size > 0 and size <= 4194304),
  memo        text not null default '' check (char_length(memo) <= 2000),
  created_at  timestamptz not null default now(),
  remind_at   timestamptz,          -- リマインドする日時
  reminded_at timestamptz,          -- 通知した日時（未通知なら空）
  deleted_at  timestamptz           -- ゴミ箱に入れた日時（30日後に完全に消す）
);

-- 一覧・期限の確認・ゴミ箱の掃除を速くする
create index if not exists skshot_screenshots_live_idx  on public.skshot_screenshots (created_at desc) where deleted_at is null;
create index if not exists skshot_screenshots_due_idx   on public.skshot_screenshots (remind_at) where reminded_at is null and deleted_at is null;
create index if not exists skshot_screenshots_trash_idx on public.skshot_screenshots (deleted_at) where deleted_at is not null;

-- 通知先（ブラウザ・スマホごとのプッシュ購読）
create table if not exists public.skshot_push_subscriptions (
  endpoint     text primary key,
  subscription jsonb not null,
  created_at   timestamptz not null default now()
);

-- 行レベルセキュリティを有効にし、ポリシーは作らない
-- → 公開用の鍵（Publishable / anon）では一切読めない。サーバーの Secret key だけが読み書きできる
alter table public.skshot_screenshots enable row level security;
alter table public.skshot_push_subscriptions enable row level security;

-- 画像の保存場所（非公開。1枚4MBまで、画像だけ）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('skshot-screenshots', 'skshot-screenshots', false, 4194304, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
