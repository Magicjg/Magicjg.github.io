create schema radar_private;
revoke all on schema radar_private from public, anon, authenticated;
create table radar_private.owner (
  singleton boolean primary key default true check(singleton),
  email_hash bytea not null,
  bound_id uuid
);
create table radar_private.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('pending','approved','denied','suspended','admin')),
  changed_at timestamptz not null default now()
);
revoke all on all tables in schema radar_private from public, anon, authenticated;

-- Only a verified email can bind the single owner, once. Metadata never assigns roles.
create function radar_private.register_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare is_owner boolean;
begin
  if tg_op = 'UPDATE' then
    if old.email is not distinct from new.email and old.email_confirmed_at is not distinct from new.email_confirmed_at then
      return new;
    end if;
  end if;
  if new.email_confirmed_at is null or new.email is null then
    delete from radar_private.members where user_id = new.id;
    return new;
  end if;
  update radar_private.owner set bound_id = new.id
    where email_hash = sha256(convert_to(lower(new.email),'UTF8'))
      and (bound_id is null or bound_id = new.id)
    returning true into is_owner;
  insert into radar_private.members(user_id,status)
    values(new.id, case when is_owner then 'admin' else 'pending' end)
    on conflict (user_id) do update set status = excluded.status,changed_at=now();
  return new;
end $$;
create trigger radar_verified_member after insert or update of email,email_confirmed_at on auth.users
  for each row execute function radar_private.register_member();
insert into radar_private.members(user_id,status)
  select id,'pending' from auth.users where email_confirmed_at is not null;

create function public.radar_access() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select status from radar_private.members where user_id = auth.uid()),'pending')
$$;
create function public.radar_accounts()
returns table(id uuid,email text,status text,registered timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.radar_access() <> 'admin' then raise insufficient_privilege; end if;
  return query select u.id,u.email::text,m.status,u.created_at
    from radar_private.members m join auth.users u on u.id=m.user_id
    where m.status <> 'admin'
    order by (m.status='pending') desc,u.created_at desc;
end $$;
create function public.radar_decide(member_id uuid, decision text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.radar_access() <> 'admin' or member_id=auth.uid() then raise insufficient_privilege; end if;
  update radar_private.members set status=decision, changed_at=now()
    where user_id=member_id and status <> 'admin' and
      ((decision='approved' and status in ('pending','denied','suspended')) or
       (decision='denied' and status='pending') or
       (decision='suspended' and status='approved'));
  if not found then raise exception 'Invalid access transition'; end if;
  if decision <> 'approved' then
    delete from public.mercadolibre_oauth_states where user_id=member_id;
  end if;
end $$;

create function public.radar_enabled(member_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from radar_private.members where user_id=member_id and status in ('admin','approved'))
$$;
revoke all on function public.radar_access(), public.radar_accounts(), public.radar_decide(uuid,text),
  public.radar_enabled(uuid), radar_private.register_member() from public,anon,authenticated;
grant execute on function public.radar_access(), public.radar_accounts(), public.radar_decide(uuid,text) to authenticated;
grant execute on function public.radar_enabled(uuid) to service_role;

create policy radar_approved_products on public.products as restrictive for all to authenticated
  using ((select public.radar_access()) in ('approved','admin'));
create policy radar_approved_prices on public.price_snapshots as restrictive for select to authenticated
  using ((select public.radar_access()) in ('approved','admin'));
create view public.radar_scheduled_products with (security_invoker=true) as
  select id,user_id,external_id from public.products where active and public.radar_enabled(user_id);
revoke all on public.radar_scheduled_products from public,anon,authenticated;
grant select on public.radar_scheduled_products to service_role;
