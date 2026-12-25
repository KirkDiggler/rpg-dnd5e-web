# Run — 2026-12-20 — World Cast S22–S32

[Studio and gameplay](https://github.com/KirkDiggler/rpg-project/issues/1905) for [World Cast](https://github.com/KirkDiggler/rpg-project/issues/1871). Base: `dev` at [ded2fc3e](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/ded2fc3e).

## Shipped

- The integration branch adds modular appearance selection, site lists, per-placement resting choices and gameplay rendering for 209 bodies — [combined preview](https://github.com/KirkDiggler/rpg-project/issues/1871#issuecomment-7884942261).

## Decided

- A list deals appearances, not creature rules. Applying its default to existing followers requires an explicit counted edit so personal choices survive — [list defaults](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/234ed8cb).
- Preserve native motion rather than offering unsupported choices. Independent walk overrides remain outside this release — [playtest](https://github.com/KirkDiggler/rpg-project/issues/1872).

- Keep the v1 recipe axis order, reserved Village pilot IDs and appended head combinations fixed because changing ordinals would silently change already saved actors — [Village recipes](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/a85fad67) and [head extensions](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/0716075e).

## Found

- A fresh-context server reopen preserved the four exact looks and three placement sources. Play and reconnect returned the same 488-byte roster for Arthur — [gate walk](https://github.com/KirkDiggler/rpg-project/issues/1871#issuecomment-7899463240).

## Mistaken

- Thumbnail capture raced the initial fade. Evaluating native idle at full weight for capture prevents a bind-pose portrait — [thumbnail fix](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/6847625d).
- A nominal walk could still halve the Brute’s shoulder span. Sampling the entire cycle exposed the arm-chain offset — [walk correction](https://github.com/KirkDiggler/rpg-project/issues/1919#issuecomment-7898730760).
- Three older tests still expected eleven resting choices or an unsupported Village default after shared activity expansion — [expanded coverage](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/51cd570d).
