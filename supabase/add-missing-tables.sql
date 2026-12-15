-- Add missing tables for Mission 1.1
-- Supabase project: jtrazntehcwbwhlwanki
-- The app writes only to: products, product_events, profiles
-- Tables to add: waste_records, store_members, planogram

-- ============================================================================
-- 1. store_members table
-- Stores shop membership with roles (owner, manager, staff)
-- ============================================================================

create table if not exists public.store_members (
  store_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'staff')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

alter table public.store_members enable row level security;

-- Policy: members read their own membership
drop policy if exists store_members_read_own on public.store_members;
create policy store_members_read_own on public.store_members
  for select to authenticated
  using (user_id = auth.uid());

-- Policy: owner/manager can read all members, staff can read their own
drop policy if exists store_members_read on public.store_members;
create policy store_members_read on public.store_members
  for select to authenticated
  using (
    public.store_role(store_id) in ('owner', 'manager')
    or user_id = auth.uid()
  );

-- Policy: owner/manager can insert members, staff can insert their own
drop policy if exists store_members_insert on public.store_members;
create policy store_members_insert on public.store_members
  for insert to authenticated
  with check (
    public.store_role(store_id) in ('owner', 'manager', 'staff')
    or (select role from public.store_members where store_id = store_members.store_id and user_id = auth.uid()) = 'staff'
  );

-- Policy: owner/manager can update member roles, staff cannot
drop policy if exists store_members_update on public.store_members;
create policy store_members_update on public.store_members
  for update to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'))
  with check (public.store_role(store_id) in ('owner', 'manager'));

-- Policy: owner/manager can delete members, staff cannot
drop policy if exists store_members_delete on public.store_members;
create policy store_members_delete on public.store_members
  for delete to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));


-- ============================================================================
-- 2. waste_records table
-- Stores waste/write-off records for products
-- ============================================================================

create table if not exists public.waste_records (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  product_id text not null,
  name text not null check (char_length(name) between 1 and 120),
  quantity integer not null check (quantity > 0 and quantity <= 100000),
  reason text not null check (reason in ('expired', 'damaged', 'stolen', 'scan', 'other')),
  note text not null default '' check (char_length(note) <= 200),
  -- Money is stored in the shop's own currency, as a number with two places.
  cost_value numeric(12, 2) not null check (cost_value >= 0),
  -- "cost" when the line had a cost price, "sell" when it did not.
  basis text not null check (basis in ('cost', 'sell')),
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users (id),
  -- "Other" is the only reason that must say something.
  constraint waste_other_needs_note check (reason <> 'other' or char_length(btrim(note)) > 0)
);

create index if not exists waste_records_store_created_idx
  on public.waste_records (store_id, created_at desc);

alter table public.waste_records enable row level security;

-- Policy: owner/manager can read all waste records
drop policy if exists waste_read on public.waste_records;
create policy waste_read on public.waste_records
  for select to authenticated
  using (
    public.store_role(store_id) in ('owner', 'manager')
    or created_by = auth.uid()
  );

-- Policy: owner/manager can insert waste records, staff can insert their own
drop policy if exists waste_insert_own on public.waste_records;
create policy waste_insert_own on public.waste_records
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.store_role(store_id) in ('owner', 'manager', 'staff')
  );

-- Policy: owner/manager can delete waste records, staff cannot
drop policy if exists waste_delete on public.waste_records;
create policy waste_delete on public.waste_records
  for delete to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));

-- Function: get store role from store_members
drop function if exists public.store_role(uuid);
create or replace function public.store_role(target_store uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role from public.store_members m
  where m.store_id = target_store and m.user_id = auth.uid()
$$;

revoke all on function public.store_role(uuid) from public;
grant execute on function public.store_role(uuid) to authenticated;


-- ============================================================================
-- 3. planogram table
-- Stores the planogram data (fridges, slots) per store
-- One row per store, contains the planogram JSON
-- ============================================================================

create table if not exists public.planogram (
  store_id uuid primary key references auth.users (id), -- simplified: references the user's shop
  plan_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.planogram enable row level security;

-- Policy: owner/manager can read planogram
drop policy if exists planogram_read on public.planogram;
create policy planogram_read on public.planogram
  for select to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));

-- Policy: owner/manager can update planogram
drop policy if exists planogram_update on public.planogram;
create policy planogram_update on public.planogram
  for update to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));

-- Policy: owner/manager can insert planogram (for new stores)
drop policy if exists planogram_insert on public.planogram;
create policy planogram_insert on public.planogram
  for insert to authenticated
  with check (public.store_role(store_id) in ('owner', 'manager'));

-- Policy: owner/manager can delete planogram
drop policy if exists planogram_delete on public.planogram;
create policy planogram_delete on public.planogram
  for delete to authenticated
  using (public.store_role(store_id) in ('owner', 'manager'));


-- ============================================================================
-- Verify the tables were created
-- ============================================================================

-- Check store_members exists
select 'store_members exists' as status
from information_schema.tables
where table_schema = 'public' and table_name = 'store_members';

-- Check waste_records exists
select 'waste_records exists' as status
from information_schema.tables
where table_schema = 'public' and table_name = 'waste_records';

-- Check planogram exists
select 'planogram exists' as status
from information_schema.tables
where table_schema = 'public' and table_name = 'planogram';

-- Check store_role function exists
select 'store_role function exists' as status
from pg_proc
where proname = 'store_role';