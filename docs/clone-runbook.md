# Runbook: recreate the REFINER clone from live

Use this to build the clone again in a new empty Supabase project. The clone
never changes the live project `jtrazntehcwbwhlwanki`.

## 1. Make the empty project

1. Make a new Supabase project. Note its project ref.
2. Do not copy auth or storage schemas. They belong to the platform.

## 2. Copy the structure

Read the live catalog, not the repo SQL files. Use `information_schema`,
`pg_catalog`, `pg_get_functiondef`, `pg_get_constraintdef`,
`pg_get_indexdef`, `pg_get_viewdef`, `pg_policies` and `pg_get_triggerdef`.

Apply in this order, one migration at a time:

1. Tables with primary keys and foreign keys.
2. Column defaults. A default that calls `current_store_id()` must come after
   the function exists. Check this step; the first clone lost four defaults
   here (see `supabase/migrations/20261225_clone_column_defaults.sql`).
3. Unique and check constraints, with exact names. Keep NOT VALID flags.
4. Indexes.
5. Functions.
6. Views.
7. Triggers (public tables and `auth.users`).
8. Enable row-level security on every public table, then add the policies.
9. Grants. The first clone used broader ALL grants; RLS still enforces access.

Run the query in `supabase/schema-drift.sql` on both projects and compare the
hashes on `(kind, k)`.

Skipped on purpose: the live trigger on `auth.sso_providers` (it calls the
live project URL with a secret key).

## 3. Seed demo data

Run `supabase/seed-demo.sql` on the clone. It makes the shop "Sediba Express"
with three demo logins, eight products, one planogram and a short log.
`supabase/reset-demo.sql` removes the demo rows and runs the seed again.

## 4. Point the app at the clone

On Vercel, project `refiner-m2be` (account `vercel_looker-puru`):

1. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to the clone.
2. Keep `SUPABASE_SERVICE_ROLE_KEY` (production only) on the clone's secret key.
3. Redeploy production. The values are sensitive, so confirm from the built
   bundle: the project ref in the JS must be the clone ref.
4. Check `refiner-m2be.vercel.app` returns 200 and the bundle name changed.

## 5. Check the clone

1. Counts: 3 auth users, 1 store, 3 profiles, 3 store members, 8 products,
   1 planogram, 8 product events.
2. Sign in through the auth API as owner and staff. Owner sees 8 products and
   8 events; staff sees 8 products and 2 own events; anon sees 0 products.
3. Password hash check: `extensions.crypt(password, encrypted_password)` is the
   same hash for each demo user.
4. Open the site and sign in with a demo login.

## 6. Rollback

Set the two `VITE_*` values back to the live project and redeploy, or promote
the last good deployment in Vercel. The live database was never changed.

## 7. Monitoring

Checked on 2026-12-25: all Supabase services on the clone are
`ACTIVE_HEALTHY` (auth, db, pooler, realtime, rest, storage). Uptime alerts
need a choice of a monitor outside Supabase (for example a Vercel uptime
check). No code change is made for that.
