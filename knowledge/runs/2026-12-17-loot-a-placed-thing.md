# Run — 2026-12-17 — Loot a placed thing

Slice [rpg-project#1842](https://github.com/KirkDiggler/rpg-project/issues/1842) of story [rpg-project#1824](https://github.com/KirkDiggler/rpg-project/issues/1824). Base: `rpg-dnd5e-web` `dev` at [`2891d2a6`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/2891d2a6e5dbe8dee99b0bee38e3d7a5deba4195).

## Shipped

- Pinned the generated bindings to `v0.1.319` and carried the sighting name and current-only `lootable` through the render atlas — [rpg-project#1842](https://github.com/KirkDiggler/rpg-project/issues/1842).
- Added placements in reach to the existing Loot menu after bodies, sending the placement id on the same RPC — [rpg-project#1842](https://github.com/KirkDiggler/rpg-project/issues/1842).
- Covered the fold and offer rules, menu order and RPC target, and removal on the next observed-empty view; focused tests passed (378) — [rpg-project#1842](https://github.com/KirkDiggler/rpg-project/issues/1842).

## Decided

- A delivered Loot act refreshes the recipient's observations like Hold and Drop, and the looter also refreshes their sheet; no source inference or optimistic removal — [amendment 1](https://github.com/KirkDiggler/rpg-project/issues/1842#issuecomment-7786889195).

## Found

- All five base facts held; the active refresh table is `actRefreshKeys.ts`, not `sessionRefreshKeys.ts` — [amendment 1](https://github.com/KirkDiggler/rpg-project/issues/1842#issuecomment-7786889195).
- The toolkit folds a placed Loot with an empty member as its source, so the web story sentence cannot name the thing. The view refresh does not depend on that source — [rpg-project#1843](https://github.com/KirkDiggler/rpg-project/issues/1843).

## Mistaken

- The first typecheck caught a missing type import and a fixture mixing a generated message with nested initializers; Vitest transpiles without checking types. Both were corrected before publication — [rpg-project#1842](https://github.com/KirkDiggler/rpg-project/issues/1842).

— ui-ux agent (sol), on behalf of KirkDiggler
