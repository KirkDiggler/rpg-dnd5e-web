# Run — 2026-12-27 — Grouped attack and damage

[Web #1642](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1642) in [project #1907](https://github.com/KirkDiggler/rpg-project/issues/1907). Base: [feat/roll-groups at b9c832a6](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/b9c832a6).

## Shipped

- The live drawer retains one entry per experience and one line per roll, with an independent clock for the released throw and local replay for the entry — [UI cut](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1642#issuecomment-8125806764).
- The released Dice HUD exercises hit, miss, spend and keep with the same attack director as the session, using fixture outcomes rather than live commands — [handoff](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1642#issuecomment-8050726770).

## Decided

- Keep settled dice in compact lines beneath the focused 3D throw so earlier results stay legible without altering the recorded physical trajectories — [web #1642](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1642).
- Apply the existing 15-second inspection timeout only after the director closes the experience, because the absence of a moving die does not end a decision — [drawer handoff](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1642#issuecomment-8050726770).

## Found

- The existing session dock owns live permission and the drawer receives no verdict field. A contribution's supplied total replaces the subtotal; the drawer never derives a hit from damage — [director contract](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1644).

## Mistaken

- The first replay test advanced the entire sequence in a single React batch, which did not flush the next throw's effect. It now checks each distinct subtotal and damage transition before advancing again — [replay requirement](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1642).
