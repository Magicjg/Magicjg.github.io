-- Only the server can read subscription URLs, encryption keys and pending alerts.
create table public.radar_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text unique not null check (length(endpoint) between 20 and 2048),
  p256dh text not null,
  auth_key text not null,
  last_test timestamptz
);
create index radar_devices_owner on public.radar_devices(user_id);
create table public.radar_alerts (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.radar_devices(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  before_price numeric(12,2) not null,
  price numeric(12,2) not null,
  currency_code text not null,
  goal boolean not null,
  created_at timestamptz not null default now(),
  due timestamptz not null default now(),
  attempts int not null default 0
);
create index radar_alerts_due on public.radar_alerts(due);
create index radar_alerts_product on public.radar_alerts(product_id);
alter table public.radar_devices enable row level security;
alter table public.radar_alerts enable row level security;
revoke all on public.radar_devices, public.radar_alerts from public, anon, authenticated;
grant select, insert, update, delete on public.radar_devices, public.radar_alerts to service_role;

create function radar_private.enqueue_drop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.radar_enabled(new.user_id) then
    insert into public.radar_alerts (device_id,product_id,before_price,price,currency_code,goal)
    select d.id,new.id,old.current_price,new.current_price,new.currency_code,
      (new.target_price is not null and new.target_currency_code = new.currency_code
        and old.current_price > new.target_price and new.current_price <= new.target_price)
    from public.radar_devices d where d.user_id = new.user_id;
  end if;
  return new;
end $$;
create trigger radar_drop after update of current_price on public.products
  for each row when (new.active and old.active and old.currency_code=new.currency_code
                     and new.current_price < old.current_price)
  execute function radar_private.enqueue_drop();

-- A suspension also removes pending deliveries. Reactivation requires a new opt-in.
create function radar_private.remove_devices() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' or new.status not in ('admin','approved') then
    delete from public.radar_devices where user_id=old.user_id;
  end if;
  return null;
end $$;
create trigger radar_remove_devices after update of status or delete on radar_private.members
  for each row execute function radar_private.remove_devices();

create function public.radar_subscribe(member uuid, url text, dh text, secret_key text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(member::text, 0));
  if not public.radar_enabled(member) then raise insufficient_privilege; end if;
  if (select count(*) from public.radar_devices where user_id=member and endpoint<>url) >= 10
    then raise exception 'Device limit'; end if;
  insert into public.radar_devices(user_id,endpoint,p256dh,auth_key)
    values(member,url,dh,secret_key) on conflict(endpoint) do update
    set p256dh=excluded.p256dh,auth_key=excluded.auth_key
    where radar_devices.user_id=member;
  if not found then raise insufficient_privilege; end if;
end $$;

-- Lease a batch atomically. Expired leases can be recovered after a worker crash.
create function public.radar_claim_alerts()
returns table (job uuid, device uuid, endpoint text, p256dh text, auth_key text,
               title text, before_price numeric, price numeric, currency_code text, goal boolean)
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.radar_alerts a where a.due<=now()
    and (a.attempts>=4 or a.created_at<now()-interval '12 hours');
  return query
    with batch as (
      select a.id from public.radar_alerts a where a.due<=now()
      order by a.due limit 24 for update skip locked
    ), leased as (
      update public.radar_alerts a set attempts=a.attempts+1,
        due=now()+interval '3 minutes' * (a.attempts+1)
      from batch b where a.id=b.id returning a.*
    )
    select a.id,d.id,d.endpoint,d.p256dh,d.auth_key,p.title,
           a.before_price,a.price,a.currency_code,a.goal
    from leased a join public.radar_devices d on d.id=a.device_id
    join public.products p on p.id=a.product_id and d.user_id=p.user_id
    where p.active and public.radar_enabled(p.user_id);
end $$;
revoke all on function public.radar_subscribe(uuid,text,text,text), public.radar_claim_alerts(),
  radar_private.enqueue_drop(), radar_private.remove_devices() from public,anon,authenticated;
grant execute on function public.radar_subscribe(uuid,text,text,text), public.radar_claim_alerts() to service_role;
