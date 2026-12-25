# Merge plan: redesign back into REFINER

## Where the two repos stand

- REFINER: `katlegojosh-prog/REFINER`, branch `main`, head `92d28e1`
  ("The Merchant: scan pop-up with camera and existing-product details pop-up",
  2026-12-17).
- Redesign clone: `katlegojx/merchant-motion-lab`, branch `main`, head
  `859e402`. It shares history with REFINER: `92d28e1` is in its history.
- The redesign adds 31 commits and changes 26 files (2,412 insertions,
  5,032 deletions).

## Files the redesign changes

From `git diff --stat 92d28e1 859e402`:

- Shell and screens: `App.tsx`, `TodayPanel.tsx`, `StockTable.tsx`,
  `ProductForm.tsx`, `ProductRow.tsx`, `PlanogramPanel.tsx`, `ReportPanel.tsx`,
  `MilestonesPanel.tsx`, `TeamPanel.tsx`, `SettingsPanel.tsx`.
- New motion and sound layer: `motion/AmbientBg.tsx`, `motion/FxLayer.tsx`,
  `motion/Media.tsx`, `motion/sound.ts`, `motion/useMotion.ts`, and
  `settings/settings.ts` (motion and sound settings).
- Styles: `styles.css` (large rewrite), `add.css`, `stock.css`,
  `planogram.css`, `progress.css`, `report.css`, `settings.css`, `team.css`.
- Build: `apps/web/package.json` (adds `motion`), `apps/web/vercel.json`
  (build command `build:lab`).

## Before the merge

1. Fix the lockfile. `package-lock.json` on the redesign branch misses
   `motion@15.0.3` and its three packages, so `npm ci` fails. Run
   `npm install` and commit the lockfile first.
2. Decide the demo button for live. `merchant-motion-lab` builds with
   `build:lab` (`VITE_SHOW_DEMO=on`). REFINER live builds with `npm run build`
   and hides the demo. Merge the code but keep REFINER's build command.
3. Decide where the schema files go. The redesign branch holds the same
   `supabase/` files as REFINER plus the clone extra files added on
   2026-12-25 (`seed-demo.sql`, `migrations/...`, `schema-drift.sql`). Keep
   those extra files out of the app merge unless wanted.

## Merge steps

1. Local REFINER clone on `main` at `92d28e1`.
2. `git remote add redesign https://github.com/katlegojx/merchant-motion-lab.git`
3. `git fetch redesign`
4. `git checkout -b redesign/merge`
5. `git merge --no-ff redesign/main` (or cherry-pick the range if a linear
   history is wanted). Expect conflicts only in `styles.css` and
   `App.tsx`; take the redesign side, since REFINER has no later commits.
6. Keep `apps/web/vercel.json` and the Vercel build on REFINER's settings, or
   copy REFINER's vercel file back if the merge changes it.
7. Run `npm install` (lockfile), then `npm run typecheck`, `npm test`,
   `npm run build`.
8. Open a pull request against REFINER `main`. Do not merge to `main` until a
   preview deploy passes.

## After the merge

- Remove the redesign repo from the active workflow, or keep it read-only.
- Piece 8 was view-only. The other pieces touch settings state and motion, so
  run the full regression list (typecheck, unit tests, browser smoke) again on
  REFINER.
