-- Run once in the SQL editor after setting both Vault secrets.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$
begin
  if (select count(*) from vault.decrypted_secrets
      where name in ('radar_url', 'radar_cron_secret') and length(decrypted_secret) > 0) <> 2 then
    raise exception 'Configura radar_url y radar_cron_secret en Vault';
  end if;
end $$;

select cron.schedule('radar-precios', '0 */12 * * *', $job$
  select net.http_post(
    url := (select rtrim(decrypted_secret, '/') from vault.decrypted_secrets where name = 'radar_url') || '/functions/v1/refresh-prices',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'radar_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$job$);
