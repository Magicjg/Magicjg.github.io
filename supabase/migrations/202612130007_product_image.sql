alter table public.products add column image_url text
  check (image_url is null or (length(image_url) <= 2048 and image_url ~ '^https://[a-z0-9.-]+\.mlstatic\.com/'));
