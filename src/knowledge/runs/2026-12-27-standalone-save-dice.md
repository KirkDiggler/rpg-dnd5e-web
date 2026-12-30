# Run — 2026-12-27 — Standalone saves

[Web #1650](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1650) follows [recent roll history #1649](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1649).

## Shipped

- Standalone saves use the shared director and saver’s lane, with a Group saves fixture and tests for repeat throws, concurrent savers and history links — [preview](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1650#issuecomment-8137765108).
- Compact marks and expanded details show only the engine’s released verdict, not a client comparison — [verdict](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/29452b6f).
- Earlier throws remain inspectable on the 3D rail, separate from the current throw — [rail](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/69ffa513).

## Decided

- Keep cast, activation and death-save paths separate because a standalone save is a distinct delivered act, not a dice term inside the initiating act — [scope](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1650#issuecomment-8137567268).
- KirkDiggler preferred smaller matte parked dice on 2026-12-27 so the original roll can be read beside damage without glare — [finish](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/5ad827b3).

## Found

- The pinned engine’s turn-end case supplies the save and a later condition removal as separate rows. The Story hold is scoped by saver, explicit cause and delivery order — [tests](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/79000ad7/src/components/session/combat-experience/useAttackPlayback.test.ts).

## Mistaken

- Replacing the canvas at each throw briefly blanked the tray. A single canvas survives normal playback transitions — [fix](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/fd7ad0ce).
