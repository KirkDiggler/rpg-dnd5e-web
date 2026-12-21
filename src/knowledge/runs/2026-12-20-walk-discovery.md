# Run — 2026-12-20 — Personal discovery on landing

[Web #1506](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1506) of [playback #1378](https://github.com/KirkDiggler/rpg-project/issues/1378). Base: [standalone timeline 7925ed22](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/7925ed22).

## Shipped

- Local walk discovery director, scene projection and per-landing reports from the movement frame loop — [slice and checks](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1506).

## Decided

- Keep the live knowledge cache current for commands and use the dispatch-time atlas as the scene's starting point. Rejoin the cache at route completion or explicit bypass, not on an arbitrary delay — [walk case](https://github.com/KirkDiggler/rpg-project/pull/1910).

- A painted prefix is not arrival. Keep the projection through gaps until the requested endpoint actually lands. WalkAct has no terminal flag, so bypass after ten idle seconds if a stopped or missing continuation never arrives; never run that fallback during motion. A failed structural patch keeps the last good projection until reconciliation — [review reproductions](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1636#pullrequestreview-6434029416).

## Found

- The castle harness delivers five newly known cells at each of three landings; a local browser probe with the complete new atlas available up front rendered 124 → 129 → 134 → 139 floor tiles — [reference corner](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1506).

## Mistaken

- Relying on the remote Story cursor to hand off local continuations left a one-step answer stuck at one step in both response orders. The live stream now hands those segments to the existing move controller — [continuation contract](https://github.com/KirkDiggler/rpg-project/issues/879).
