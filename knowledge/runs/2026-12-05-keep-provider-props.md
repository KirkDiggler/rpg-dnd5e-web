# Run — 2026-12-05 — Keep readiness S2 provider prop exposure

Slice [rpg-project#1581](https://github.com/KirkDiggler/rpg-project/issues/1581) of story [rpg-project#1571](https://github.com/KirkDiggler/rpg-project/issues/1571). Starting baseline: Web dev at [38e0fd97](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/38e0fd97b474c55f8ce176d14d8b514d52ab87c3).

## Shipped

- Added explicit selection of six published generic props, generated recipes and first-run texture roster through the existing resolver; integrated the accepted provider material extension using ordinary pinned resources, pending PR review/merge — [S2](https://github.com/KirkDiggler/rpg-project/issues/1581).

## Decided

- Pin the generic prop unit through its existing generated catalog, because thumbnails exposed the old HEAD dependency; the separate custom-dice root retains its existing ownership — [R1 approval and task contract](https://github.com/KirkDiggler/rpg-project/issues/1581#issuecomment-7448000589).

- Keep curated variants/companions and rendering ownership unchanged because the gap is provider-to-palette projection, not model conversion; specialized lightning dice and extra variants remain outside this slice — [checked plan](https://github.com/KirkDiggler/rpg-project/issues/1581).
- Kirk accepted the owned early view before normal integration and review, preserving the visual-choice boundary — [acceptance](https://github.com/KirkDiggler/rpg-project/issues/1581#issuecomment-7446720631).

## Found

- Ordinary pinned sync overlays characters/NPCs/world/materials/items/ground, but deliberately leaves generic props and their thumbnails at provider HEAD. An older clean provider checkout therefore loses the new thumbnail directory despite the new material pin; R1 was approved and the existing generated prop owner now pins models/companions/thumbnails together. An actual older-HEAD sync and 50 focused generator/packaging/sync tests prove delivery without an explicit provider override — [S2](https://github.com/KirkDiggler/rpg-project/issues/1581).

- All 45 prior prop recipes remain identical; six new recipes yield 388 Studio entries with material bindings; Original/apply/undo/redo/reset, same-GLB placement isolation, native Save/Open and captured Play/reload passed with zero page errors, failed requests or preview requests — [S2](https://github.com/KirkDiggler/rpg-project/issues/1581).

## Mistaken

- Final-pin CI exposed a 15s packaging-test timeout: the directory/ignore-rule check unnecessarily performed a full workflow before its own full sync. Removed that duplicated preparation, added an initially failing cold-runtime assertion, and preserved all metadata/resource checks and the timeout; measured local duration fell from 7.873s to 4.591s, with the independent full-workflow test still passing — [catch-up and timing evidence](https://github.com/KirkDiggler/rpg-project/issues/1581#issuecomment-7533530616).

- Independent review found that preserving the new prop pin also broke the old props:sync adoption command. Added an explicit --props owner mode and pinned-object checks before/after ordinary sync; the real npm entrypoint now adopts changed model filenames, and corrupted images or mismatched committed metadata refuse without silently advancing the pin — [review I-1/M-1](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1555#pullrequestreview-6207275878).

- A repeated browser run reused a seated test character, and its replacement readiness predicate confused visible button text with the accessible label. Used a fresh seeded cleric, corrected the semantic readiness check and retained per-run reports; the final normal-pinned editor/persistence/Play checks pass without page/network/preview failures — [S2](https://github.com/KirkDiggler/rpg-project/issues/1581).

- The initial plan missed required palette thumbnails; the full gate found six missing images plus two tests assuming their target appeared on the first page. Added verified private-provider thumbnail projection and actual search setup without relaxing assertions; 172 focused tests pass — [gap and checked-plan correction](https://github.com/KirkDiggler/rpg-project/issues/1581#issuecomment-7447210448).

- The broad assets:sync:bump command updates customization/NPC owners, not the separately pinned material owner; inspected the sync dispatch, restored only those just-generated unrelated pin changes and used --world-materials followed by ordinary pinned sync — [S2](https://github.com/KirkDiggler/rpg-project/issues/1581).
- The first Play driver chose an unseeded rogue and made character selection optional, allowing editor checks to proceed without a character; Play correctly refused. The corrected driver requires selection of the seeded barbarian and passes through Play/reload — [S2](https://github.com/KirkDiggler/rpg-project/issues/1581).
- Initial early-view fixture omitted the castle commoner template, while the first camera-bounds probe measured interaction proxies; the server refusal and loaded-surface inspection identified both. The corrected fixture carries the source template and final evidence measures actual models — [early view](https://github.com/KirkDiggler/rpg-project/issues/1581#issuecomment-7445831161).
