# Background simulation freeze · 2026-12-25

## Defect and change

`src/11-loop.js::frameWork()` called `stepSim(rawDt)` before returning for `pageHidden`. Under a browser that keeps throttled animation frames alive after `visibilitychange`, the garden was invisible but its simulation clock and wind clock still advanced. The loop now checks `pageHidden` before stepping simulation; visible-frame timing and the existing hidden-page render early return are unchanged.

## Red/green reproduction

The mobile lifecycle browser guard was extended to sample `window.__garden.simClock()` immediately after dispatching `visibilitychange(hidden)` + `pagehide`, then after the existing 1.5-second no-input observation.

- Before fix: iPhone 13 simulated device `simTime 6.483 → 6.583`; Pixel 7 `6.767 → 6.867`. Both failed only the new freeze assertion. Existing touch cancel/release checks passed.
- After fix: iPhone 13 `6.317 → 6.317`; Pixel 7 `6.833 → 6.833`. Guard **52/52 PASS**. On both profiles, cancel, background/foreground, address-bar resize, orientation change, multitouch and lost pointer capture all release cleanly; walking/look remain usable after return; no horizontal overflow or page errors.

## Related interaction/space checks

- `probe/koi-orbit.mjs`: 9/9 pass; all 7 tracks × 9 jitter levels × 720 phases remain within pond polygon, minimum analytic shore margin 1.332m, current 11 fish and 2 turtles inside.
- `probe/ripple-bounds.mjs`: 7/7 pass; 7,378 rain ripple samples stayed inside pond, center click produced ripple and bait, no page/console errors.
- Earlier A/B experiment for `animlod=0` and `postfx=full` under low tier found p50/p95 unchanged at the 16.7ms display cadence and deltas within noise. No post stack change was made from those inconclusive measurements.

## Verification

After the simulation-order fix: `npm run check`; `npm run -s unit` (core 391 / light 245 / actor 17); `npm run -s audit`; `gate-count-sync`; `docs-sentinel`; `verify-all --kind=node`; `npm test` smoke 57; and `npm run build:prod` all pass. Full true-GPU `npm run verify` was not run in this change batch.
