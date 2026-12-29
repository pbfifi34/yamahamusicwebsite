-- ACI Motors / Yamaha Music dashboard: schema
-- Clean-slate migration: drops every object this project owns, then recreates
-- from scratch. Destructive against an existing database (wipes profiles,
-- tasks, kpis, products, transactions). approved is defined inline in the
-- CREATE TABLE so no later ALTER/index ordering issue can arise.

-- ---- Drop everything we own (clean slate) ----

drop trigger if exists on_auth_user_created on auth.users;

drop function if exists public.handle_new_user() cascade;
drop function if exists public.set_updated_at() cascade;

drop table if exists public.transactions cascade;
drop table if exists public.products cascade;
drop table if exists public.kpis cascade;
drop table if exists public.tasks cascade;
drop table if exists public.profiles cascade;

-- ---- Create ----

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(btrim (full_name)) > 0),
  designation text not null default '',
  email text,
  role text not null default 'employee'
    check (role in ('employee', 'manager', 'admin')),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_approved_idx
  on public.profiles (approved)
  where approved;

create unique index if not exists profiles_email_lower_idx
  on public.profiles (lower (email))
  where email is not null;

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  assigned_to uuid not null references public.profiles (id) on delete cascade,
  description text not null check (length (btrim (description)) > 0),
  priority text not null default 'medium'
    check (priority in ('high', 'medium', 'low')),
  deadline date not null,
  status text not null default 'assigned'
    check (status in ('assigned', 'pending', 'completed')),
  created_by uuid not null references public.profiles (id),
  created_by_role text not null
    check (created_by_role in ('employee', 'manager', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists tasks_assigned_idx on public.tasks (assigned_to);
create index if not exists tasks_deadline_idx on public.tasks (deadline);
create index if not exists tasks_status_idx on public.tasks (status);

-- ---------------------------------------------------------------------------
-- KPIs
-- ---------------------------------------------------------------------------

create table public.kpis (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length (btrim (title)) > 0),
  period_type text not null check (period_type in ('week', 'month')),
  period_start date not null,
  period_end date not null,
  target numeric (14, 2) not null check (target > 0),
  actual numeric (14, 2) not null default 0 check (actual >= 0),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kpis_period_order check (period_end >= period_start),
  constraint kpis_unique_period
    unique (employee_id, title, period_type, period_start)
);

create index if not exists kpis_employee_idx on public.kpis (employee_id);
create index if not exists kpis_period_idx on public.kpis (period_start, period_end);

-- ---------------------------------------------------------------------------
-- Products and transactions
-- ---------------------------------------------------------------------------

create table public.products (
  code text primary key
    check (code ~ '^[A-Za-z0-9_-]{1,32}$'),
  name text not null check (length (btrim (name)) > 0),
  category text not null default 'Uncategorised',
  opening_stock numeric (14, 3) not null default 0
    check (opening_stock >= 0),
  opening_date date not null default '2026-12-28'
    check (opening_date = '2026-12-28'),
  mrp numeric (14, 2) not null default 0 check (mrp >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  product_code text not null references public.products (code) on delete restrict,
  type text not null check (type in ('sale', 'purchase')),
  units numeric (14, 3) not null check (units > 0),
  amount numeric (14, 2) not null check (amount >= 0),
  transaction_date date not null check (transaction_date >= '2026-12-28'),
  recorded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create index if not exists transactions_product_date_idx
  on public.transactions (product_code, transaction_date);
create index if not exists transactions_date_idx
  on public.transactions (transaction_date);
create index if not exists transactions_recorder_idx
  on public.transactions (recorded_by);

-- ---------------------------------------------------------------------------
-- Updated-at helper
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists kpis_set_updated_at on public.kpis;
create trigger kpis_set_updated_at
  before update on public.kpis
  for each row execute function public.set_updated_at();

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- New-user profile: role and approval are never taken from signup metadata.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, designation, email, role, approved)
  values (
    new.id,
    coalesce(nullif (btrim (new.raw_user_meta_data ->> 'full_name'), ''),
             split_part (new.email, '@', 1)),
    coalesce(nullif (btrim (new.raw_user_meta_data ->> 'designation'), ''),
             ''),
    new.email,
    'employee',
    false
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
