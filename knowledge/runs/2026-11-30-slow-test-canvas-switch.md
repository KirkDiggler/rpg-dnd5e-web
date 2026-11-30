# Run — 2026-11-30 — studio test time canvas-switch test

Slice [rpg-project#1369](https://github.com/KirkDiggler/rpg-project/issues/1369) of the studio test-time line. Base: `rpg-dnd5e-web` `dev` at [`82642a4e`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/82642a4e).

## Shipped

- The "creates one Canvas" test keeps one extra Layout/3D pair instead of four — PR on rpg-dnd5e-web (Refs rpg-project#1369).

## Decided

- Only the repetition after three switches already proved one canvas, same element and paused-while-hidden was removed; one pair stays so "a later switch does not remount" is still proved — [slice brief](https://github.com/KirkDiggler/rpg-project/issues/1369#issuecomment-7270718359).

## Found

- Per-step times before (ms, three runs): mount+settled 301-324, first 3D 473-496, Layout 914-962, 3D 256-260, four-pair loop 4469-4686, Encounter click 850-870, Build click 869-885; the loop is about 55 percent of the 8.0-8.4 s test — [issue 1369](https://github.com/KirkDiggler/rpg-project/issues/1369).
- After: 4.97, 4.99, 4.80 s for the test alone — [issue 1369](https://github.com/KirkDiggler/rpg-project/issues/1369).

## Mistaken

- The first timing marks used console.log, which the suite swallows; marks were written to a file instead — [issue 1369](https://github.com/KirkDiggler/rpg-project/issues/1369).
