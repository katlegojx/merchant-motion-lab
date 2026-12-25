# Supabase migrations for the clone

The clone database is project `rmknyuckyvpmexrerdjf` (account `supabase_train-pipper`).
The live database is project `jtrazntehcwbwhlwanki` (account `supabase_stitch-ovula`).
Never point these files at the live project.

## What is already tracked

The first 14 changes were applied as tracked migrations through the Supabase
tool. They are recorded in `supabase_migrations.schema_migrations` on the clone:

- 20261225140659 clone_tables_core
- 20261225140716 clone_tables_rest
- 20261225140728 clone_indexes
- 20261225140735 clone_rls_enable
- 20261225141002 clone_fn_batch2
- 20261225141022 clone_fn_batch1
- 20261225141041 clone_fn_batch3
- 20261225141047 clone_fn_batch4
- 20261225141052 clone_fn_priority
- 20261225141112 clone_policies
- 20261225141143 clone_views
- 20261225141150 clone_triggers_public
- 20261225141206 clone_grants
- 20261225141305 clone_fix_constraint_names

Their SQL was generated from the live catalog and applied once. The statements
are not stored in the repository; the catalog checksums in
`supabase/schema-drift.sql` are the check that the result matches live.

## New changes

Add one file per change in this folder, named `YYYYMMDD_short_name.sql`.
Apply it through the Supabase migration tool so the history row is created.
A file that is applied is never edited again. Fix it with a new file.

Files added on 2026-12-25:

- `20261225_clone_column_defaults.sql`: restores four column defaults the clone
  lost. Applied as tracked migration `clone_column_defaults`.

## Seed data

`supabase/seed-demo.sql` adds the demo shop "Sediba Express". It is data, not
schema, and is not a tracked migration. `supabase/reset-demo.sql` removes the
demo rows and runs the seed again.
