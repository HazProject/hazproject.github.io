-- ============================================================
-- UK BASKET — SUPABASE SCHEMA (30,000+ UK GROCERY PRODUCTS)
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> Run
-- ============================================================

-- 1. Enable fast fuzzy / substring search across 30,000+ product names
create extension if not exists pg_trgm;

-- 2. Main products table
create table if not exists public.uk_grocery_products (
  id text primary key,
  name text not null,
  brand text not null default 'Own Brand',
  is_branded boolean not null default false,
  is_exclusive boolean not null default false,
  category text not null default 'Pantry & Tins',
  unit text not null default '1 item',
  emoji text not null default '🛒',
  search_query text not null,
  image_url text,
  prices jsonb not null,
  available_stores text[] not null default '{}',
  has_promo boolean not null default false,
  min_price numeric(8, 2) not null default 0,
  max_loyalty_saving numeric(8, 2) not null default 0,
  updated_at timestamptz not null default now()
);

-- 3. Sync metadata table (single row id = 'main')
create table if not exists public.uk_grocery_meta (
  id text primary key,
  last_updated timestamptz not null default now(),
  total_products integer not null default 0,
  update_schedule text not null default 'Daily 06:00 UK (GitHub Actions)',
  notes text
);

-- 4. Performance indexes for instant server-side search & filtering
create index if not exists idx_ukg_name_trgm
  on public.uk_grocery_products using gin (name gin_trgm_ops);

create index if not exists idx_ukg_brand_trgm
  on public.uk_grocery_products using gin (brand gin_trgm_ops);

create index if not exists idx_ukg_category
  on public.uk_grocery_products (category);

create index if not exists idx_ukg_has_promo
  on public.uk_grocery_products (has_promo);

create index if not exists idx_ukg_min_price
  on public.uk_grocery_products (min_price);

create index if not exists idx_ukg_available_stores
  on public.uk_grocery_products using gin (available_stores);

create index if not exists idx_ukg_flags
  on public.uk_grocery_products (is_branded, is_exclusive);

-- 5. Row Level Security: public read-only (safe for anon key), writes via service_role only
alter table public.uk_grocery_products enable row level security;
alter table public.uk_grocery_meta enable row level security;

drop policy if exists "Public read uk_grocery_products" on public.uk_grocery_products;
create policy "Public read uk_grocery_products"
  on public.uk_grocery_products
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read uk_grocery_meta" on public.uk_grocery_meta;
create policy "Public read uk_grocery_meta"
  on public.uk_grocery_meta
  for select
  to anon, authenticated
  using (true);

-- Seed initial meta row
insert into public.uk_grocery_meta (id, total_products, notes)
values ('main', 0, 'Ready for initial GitHub Actions sync')
on conflict (id) do nothing;
