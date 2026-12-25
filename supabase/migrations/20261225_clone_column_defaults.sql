-- Restore four column defaults that the clone lost.
-- The clone created the tables before current_store_id() existed, so these
-- defaults were skipped. Live jtrazntehcwbwhlwanki has all four.
-- Applied to rmknyuckyvpmexrerdjf on 2026-12-25 as tracked migration
-- clone_column_defaults. Safe to run again.

alter table public.analytics_events alter column store_id set default public.current_store_id();
alter table public.product_events alter column store_id set default public.current_store_id();
alter table public.products alter column store_id set default public.current_store_id();
alter table public.stores alter column created_at set default now();
