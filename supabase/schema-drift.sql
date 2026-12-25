-- Schema drift check between live jtrazntehcwbwhlwanki and the clone
-- rmknyuckyvpmexrerdjf.
--
-- Run this exact query on both projects (read-only). Compare the rows on
-- (kind, k). Each pair must have the same h value.
--
-- Run on 2026-12-25 after the defaults fix:
--   * col, con, idx, fn, pol, trg, view: all match except the four items
--     listed at the bottom; those are semantically equal.
--   * Live has no row for the trigger on auth.sso_providers; that object is
--     intentionally skipped (auth schema is not cloned).
--
-- Known cosmetic differences (same meaning):
--   * fn accept_team_invite: blank lines differ only.
--   * fn shelf_health_score: comments differ only.
--   * pol shop_settings: live writes (select current_store_id()) and the
--     clone writes current_store_id().
--   * view engagement_weekly: the clone has extra parentheses from deparse.

with c as (
  select 'col' as kind, table_name as k,
         md5(string_agg(column_name || ':' || data_type || ':' || is_nullable || ':' || coalesce(column_default, '~'), ',' order by ordinal_position)) as h
  from information_schema.columns
  where table_schema = 'public'
  group by table_name
), k as (
  select 'con' as kind, conrelid::regclass::text as k,
         md5(string_agg(conname || ':' || pg_get_constraintdef(oid), ',' order by conname)) as h
  from pg_constraint
  where connamespace = 'public'::regnamespace
  group by 1, 2
), i as (
  select 'idx' as kind, tablename as k,
         md5(string_agg(indexname || ':' || indexdef, ',' order by indexname)) as h
  from pg_indexes
  where schemaname = 'public'
  group by tablename
), f as (
  select 'fn' as kind, proname as k, md5(pg_get_functiondef(oid)) as h
  from pg_proc
  where pronamespace = 'public'::regnamespace and prokind = 'f'
), t as (
  select 'trg' as kind, tgrelid::regclass::text as k,
         md5(string_agg(tgname || ':' || pg_get_triggerdef(oid), ',' order by tgname)) as h
  from pg_trigger
  where not tgisinternal
    and tgrelid::regclass::text in ('public.products', 'public.profiles', 'auth.users')
  group by 1, 2
), v as (
  select 'view' as kind, viewname as k, md5(coalesce(pg_get_viewdef(viewname::regclass), '')) as h
  from pg_views
  where schemaname = 'public'
), p as (
  select 'pol' as kind, tablename as k,
         md5(string_agg(policyname || ':' || cmd || ':' || coalesce(qual, '~') || ':' || coalesce(with_check, '~') || ':' || array_to_string(roles, ','), ',' order by policyname)) as h
  from pg_policies
  where schemaname = 'public'
  group by 1, 2
)
select * from c
union all select * from k
union all select * from i
union all select * from f
union all select * from t
union all select * from v
union all select * from p
order by 1, 2;
