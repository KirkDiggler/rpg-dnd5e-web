# Run — 2026-12-20 — Activate attack dice

## Shipped

- [GameView](../../components/game/GameView.tsx) supplies the live drawer for joined and resumed sessions, composing [the attack bridge](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1640) with [the drawer](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1639).

## Decided

- Supply the renderer at the shared game entry because both paths reach the same keyed seat there. [The session](../../components/session/SessionEncounterView.tsx) owns ordering and the drawer only receives released throws.

## Found

- The [two-seat walk](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1632#issuecomment-7900637990) showed the same fall at different local times on fighter and bard.

## Mistaken

- A preview alone does not prove the default game mounts the drawer. The [resume test](../../components/session/SessionEncounterView.test.tsx) failed to find Table rolls with the injection removed.
