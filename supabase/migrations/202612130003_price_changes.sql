-- The price and its history commit together, including the first observation.
alter table public.products add column current_price numeric(12,2) check (current_price > 0);

update public.products p set current_price = (
  select s.price from public.price_snapshots s
  where s.product_id = p.id and s.currency_code = p.currency_code
  order by s.observed_at desc limit 1
);

create function public.record_radar_price() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.current_price is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.current_price is not distinct from old.current_price
       and new.currency_code = old.currency_code then return new; end if;
  end if;
  insert into public.price_snapshots(product_id, price, currency_code, observed_at)
    select new.id, new.current_price, new.currency_code,
           greatest(clock_timestamp(), max(observed_at) + interval '1 millisecond')
    from public.price_snapshots where product_id = new.id;
  return new;
end;
$$;

create trigger record_radar_price
after insert or update of current_price, currency_code on public.products
for each row execute function public.record_radar_price();

grant select, delete on public.products to authenticated;
grant select on public.price_snapshots to authenticated;
grant all on public.products, public.price_snapshots, public.mercadolibre_connections,
  public.mercadolibre_oauth_states to service_role;
