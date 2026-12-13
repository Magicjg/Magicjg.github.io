create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('mercadolibre')),
  external_id text not null,
  title text not null,
  product_url text not null,
  currency_code text not null default 'MXN',
  target_price numeric(12, 2) check (target_price is null or target_price > 0),
  target_currency_code text not null default 'MXN',
  active boolean not null default true,
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform, external_id)
);

create index if not exists products_user_active_idx
  on public.products (user_id, active, created_at desc);

create table if not exists public.price_snapshots (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products(id) on delete cascade,
  price numeric(12, 2) not null check (price > 0),
  currency_code text not null default 'MXN',
  observed_at timestamptz not null default now(),
  unique (product_id, observed_at)
);

create index if not exists price_snapshots_product_date_idx
  on public.price_snapshots (product_id, observed_at desc);

-- Tokens are only accessed by Edge Functions using the service-role key.
create table if not exists public.mercadolibre_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  meli_user_id bigint,
  updated_at timestamptz not null default now()
);

create table if not exists public.mercadolibre_oauth_states (
  state text primary key,
  code_verifier text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.price_snapshots enable row level security;
alter table public.mercadolibre_connections enable row level security;
alter table public.mercadolibre_oauth_states enable row level security;

create policy "Users can read their own products"
  on public.products for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can delete their own products"
  on public.products for delete
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can read snapshots for their products"
  on public.price_snapshots for select
  to authenticated
  using (
    exists (
      select 1
      from public.products
      where products.id = price_snapshots.product_id
        and products.user_id = auth.uid()
    )
  );

-- No client-side policies are created for OAuth credentials or states.
-- Edge Functions use the service-role key after validating the user's JWT.
