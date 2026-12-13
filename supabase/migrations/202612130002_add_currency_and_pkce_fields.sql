-- Additive follow-up so an already-created MVP schema can be upgraded safely.
alter table public.products
  add column if not exists target_currency_code text not null default 'MXN';

alter table public.mercadolibre_oauth_states
  add column if not exists code_verifier text not null default '';
