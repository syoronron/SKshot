-- =====================================================================
-- SKshot：スクショの要約（読み取った文字と要約）を保存する欄を追加
-- Supabase の SQL Editor に貼り付けて「Run」。何回実行しても大丈夫です。
-- 20261202000000_init.sql を実行したあとに実行してください。
-- =====================================================================

alter table public.skshot_screenshots
  add column if not exists text        text not null default '' check (char_length(text) <= 5000),
  add column if not exists summary     text not null default '' check (char_length(summary) <= 500),
  add column if not exists analyzed_at timestamptz;   -- 要約した日時（未要約なら空）
