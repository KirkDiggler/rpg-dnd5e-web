# Run — 2026-11-28 — Placeable courtyard asset integration

## Shipped

- No merge or deployment; the feature branch normally adopts337 world entries from providerbba2b38 and the verified channel catalog from4e5c24a — [slice1192](https://github.com/KirkDiggler/rpg-project/issues/1192).

## Decided

- Add assets to the palette rather than author a courtyard layout, following the operator's correction and Ready export; existing Tree Round01/03 retain ownership and only22 new Kingdom models plus the lantern are added — [source selection870](https://github.com/KirkDiggler/rpg-project/issues/870).
- Use the approved512px runtime copies without changing geometry/calibration or source files; the22 Kingdom atlases total22MiB decoded instead of1408MiB before mips — [operator approval](https://github.com/KirkDiggler/rpg-project/issues/870#issuecomment-7248378860).
- Keep the previous preview untouched and verify in a separate3200/8140 environment with detached consumer/API worktrees, because a served tree must not reload builder edits — [integration plan](https://github.com/KirkDiggler/rpg-project/blob/design/material-channels/ideas/material-channels/integration-assets.md).

## Found

- All23 real palette drag/drop placements match pinned resource hashes, declared dimensions and grounding; Undo restores each preceding document. Real lantern Default/Off/0.5/2/Default controls preserve the map/tint — [private evidence](https://github.com/KirkDiggler/rpg-game-assets/tree/feat/material-channels/evidence/material-channels/remaining-assets-runtime512).
- Independent lanterns2/Off survive UI native save, captured Play/reload, a changed source plus cold host, and two distinct player/browser recipients without a source fetch or page crash — [private evidence](https://github.com/KirkDiggler/rpg-game-assets/tree/feat/material-channels/evidence/material-channels/remaining-assets-runtime512).
- 153 focused tests and types pass; full normal CI passes11922 tests/31 skips,932 files/1 skip plus format/lint/types/build/production guards. Actual test transcript checked despite an npm script-listing notice that itself exited0; no assertions, skips or timeouts changed — [slice1192](https://github.com/KirkDiggler/rpg-project/issues/1192).

## Mistaken

- The first full-castle placement probe timed out without a completed report; its replacement correctly bounds the asset test, not the product. The pad initially treated compressed cell rows as individual cells; the engine refused its empty floor. Existing regionCells/toRows helpers produce49 real cells, and all23 checks were repeated with zero engine refusals before Play proof — [private record](https://github.com/KirkDiggler/rpg-game-assets/blob/feat/material-channels/evidence/material-channels/remaining-assets-runtime512/README.md).
