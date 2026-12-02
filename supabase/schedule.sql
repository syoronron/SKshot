-- =====================================================================
-- SKshot：リマインドを1分ごとに確認する定期実行
-- 公開URLが決まってから、SQL Editor で実行します。
--
-- 実行前に、下の2か所（★）を自分の値に書き換えてください。
--   ★1 公開URL（例：https://skshot-xxxx.vercel.app）。最後の / は付けない
--   ★2 Vercel に設定した CRON_SECRET と同じ文字列
-- 値は Supabase Vault に暗号化して保存し、定期実行のたびに取り出して使います。
-- 書き換えてもう一度実行すると、値が更新されます。
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
declare
  app_url     text := 'https://★1-ここに公開URL';
  cron_secret text := '★2-ここにCRON_SECRET';
  existing    uuid;
begin
  select id into existing from vault.secrets where name = 'skshot_app_url';
  if existing is null then
    perform vault.create_secret(app_url, 'skshot_app_url');
  else
    perform vault.update_secret(existing, app_url);
  end if;

  select id into existing from vault.secrets where name = 'skshot_cron_secret';
  if existing is null then
    perform vault.create_secret(cron_secret, 'skshot_cron_secret');
  else
    perform vault.update_secret(existing, cron_secret);
  end if;
end $$;

-- 同じ名前の予定があれば入れ替える
select cron.unschedule(jobid) from cron.job where jobname = 'skshot-reminders';

select cron.schedule(
  'skshot-reminders',
  '* * * * *',
  $$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'skshot_app_url') || '/api/cron/reminders',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'skshot_cron_secret')
    ),
    timeout_milliseconds := 20000
  );
  $$
);

-- 確認：直近の実行結果（status_code が 200 なら成功）
-- select status_code, content, created from net._http_response order by created desc limit 5;
