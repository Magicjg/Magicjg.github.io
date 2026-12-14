-- Run in the same project after schedule.sql. No HTTP call while the queue is empty.
select cron.schedule('radar-avisos', '* * * * *', $job$
  select net.http_post(
    url := (select rtrim(decrypted_secret, '/') from vault.decrypted_secrets where name='radar_url') || '/functions/v1/radar-push',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='radar_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) where exists(select 1 from public.radar_alerts where due<=now());
$job$);
