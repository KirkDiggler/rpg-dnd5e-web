# Run — 2026-12-20 — A released swing

## Shipped

- Session renderer input and a controllable attack/damage path for [web #1632](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1632). The [drawer](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1638) is a separate consumer; the route tests supply a stand-in.

## Decided

- Use the [existing Story cursor](../../components/session/combat-experience/useCombatStoryPacing.ts) to start each reconciled swing because delivery can precede a monster's walk. A missing renderer report has a bounded exit per released throw, never a countdown while the walk is pending.
- Reserve an ordinary response for the matching trace, but leave paused rolls with the [choice flow](../../components/session/combat-experience/useAttackPlayback.ts) because that outcome cannot arrive until someone answers.

- Hold the target’s [last displayed health and initiative](../../components/session/useAttackTruth.ts) and [observed standing](../../components/session/downedReveal.ts), not the live declarations. A refresh can remove the whole strip before the dice settle, and an attack alone cannot establish the target’s previous standing. Commands still need the server’s latest permissions.

## Found

- [Roller and witness route tests](../../components/session/SessionEncounterView.test.tsx) exercise an early downed sighting, linked fall, Story, map and loot. The attack pool omits the supplied AC and beaten flag; the drawer needs neither to render the dice.

## Mistaken

- Holding the map alone still offered the fallen body for loot. The [session](../../components/session/SessionEncounterView.tsx) now derives both from the same presented standing.
