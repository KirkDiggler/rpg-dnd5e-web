# Run — 2026-12-20 — Released dice drawer

Slice [web#1638](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1638) of [rpg-project#1907](https://github.com/KirkDiggler/rpg-project/issues/1907). Base: `feat/attack-playback` at [e2343d4e](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/e2343d4e).

## Shipped

- `LiveDiceDrawer` renders the released throws, reports each original completion and retains the settled frames for local replay — [renderer](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/935bf41c442aa12b1d977e0a2d2934185bddfa00).
- Dice HUD keeps the independent fixture bench and adds `released=1` to exercise the real timeline contract without session commands — [preview evidence](https://github.com/KirkDiggler/rpg-project/issues/1907#issuecomment-7900264555).

## Decided

- KirkDiggler approved following the existing timing on 2026-12-19: the drawer consumes only released groups so it cannot reveal the next attack or damage early — [R4](https://github.com/KirkDiggler/rpg-project/issues/1907#issuecomment-7879441607).
- Released dice use stable accents from supplied identities, not fixture owners or an inferred faction, because the contract carries no appearance registry — [handoff](https://github.com/KirkDiggler/rpg-project/issues/1907#issuecomment-7900114714).

- A collapsed result retires after 15 seconds without focus, hover or playback to leave time for inspection without filling the HUD with history — [drawer review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1639#discussion_r4996944620).
- A replacement permanently retires the prior result even if cancelled; otherwise an old roll can remount as new work — [cancellation test](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/935bf41c/src/components/ui/dice/LiveDiceDrawer.test.tsx).
- KirkDiggler requested keeping 3D open for the next roll on 2026-12-20 because it was hard to open the new row in time. An active roller keeps the tray during overlapping throws; closing opts out — [renderer slice](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1638).

## Found

- The initial focused dice, Concepts dice and playback run reported 997 passing tests; the reviewer’s later run reported 996 passing and one skipped; Chrome showed a replay for Mira followed by Aldric's recorded reroll and supplied total — [preview evidence](https://github.com/KirkDiggler/rpg-project/issues/1907#issuecomment-7900264555).

## Mistaken

- Keying by throw alone did not prevent a reordered row from reconnecting effects in Strict Mode. Keeping the first-seen roller order prevents an extra simulation and keeps the next throw in its slot — [regression test](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/935bf41c/src/components/ui/dice/LiveDiceDrawer.test.tsx).
