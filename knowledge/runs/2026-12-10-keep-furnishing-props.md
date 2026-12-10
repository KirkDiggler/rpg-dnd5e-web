# Run — 2026-12-10 — Keep furnishing props in Studio

[Slice #1655](https://github.com/KirkDiggler/rpg-project/issues/1655), parent #1571. Starting Web baseline: shipped S2 d22bdee9; current dev table-offer changes were merged normally during integration.

## Shipped

- Added twelve exact world-asset entries through generated provider pins, with private thumbnail metadata and matching material targets; no new renderer or public licensed binaries — [slice](https://github.com/KirkDiggler/rpg-project/issues/1655).
- Verified ordinary pinned sync,400-entry material coverage, actual palette placement, Original/edit/undo/redo/reset and duplicate isolation, native Save/Open and captured Play/reload — [delivery record](https://github.com/KirkDiggler/rpg-project/issues/1655).

## Decided

- Keep the existing world-asset/material owners because the consumer already supports these static models and exact references; generic legacy prop pins and curated variants remain unchanged — [publication plan](https://github.com/KirkDiggler/rpg-project/issues/1655#issuecomment-7574097587).
- Adopt the explicitly approved512px runtime derivative because whole-pack source atlases made a small furnishing set unnecessarily expensive; retain full-resolution inputs privately and preserve the accepted geometry/material roles — [approval](https://github.com/KirkDiggler/rpg-project/issues/1655#issuecomment-7576100224).

## Found

- The same headless scene measured1349→23MiB decoded model RGBA8 and14.283→1.222s cold loading. Software-renderer timings are not a general hardware performance guarantee — [comparison record](https://github.com/KirkDiggler/rpg-project/issues/1655#issuecomment-7575388941).
- Table Wood01 has existing support metadata set false. Do not infer support from a model name or silently change an old provider recipe; explicit-height arrangements and declared-support placement both work — [Assets#367](https://github.com/KirkDiggler/rpg-game-assets/issues/367).

## Mistaken

- The aggregate browser probe initially used an async waitForFunction predicate; the installed Playwright poller treated its Promise as truthy before the scene loaded. Explicit awaited polling corrected the probe, rather than misclassifying the empty renderer as a product or GPU defect — [investigation record](https://github.com/KirkDiggler/rpg-project/issues/1655#issuecomment-7575388941).
