-- Limit API roles independently of row-level policies.
revoke all privileges on table public.products, public.price_snapshots,
  public.mercadolibre_connections, public.mercadolibre_oauth_states
  from public, anon, authenticated;
grant select, delete on table public.products to authenticated;
grant select on table public.price_snapshots to authenticated;
revoke all on sequence public.price_snapshots_id_seq from public, anon, authenticated;
revoke execute on function public.record_radar_price() from public, anon, authenticated;

-- Retain just the latest pending authorization per account.
create unique index mercadolibre_one_pending_per_user
  on public.mercadolibre_oauth_states(user_id);
