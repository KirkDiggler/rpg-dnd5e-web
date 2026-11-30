# Run — 2026-11-30 — the machine story S8f the open lines say when they changed under you

Slice [rpg-project#1370](https://github.com/KirkDiggler/rpg-project/issues/1370) of story [rpg-project#989](https://github.com/KirkDiggler/rpg-project/issues/989). Base: `rpg-dnd5e-web` `dev` at [`9722ef5a`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/9722ef5a).

## Shipped

- An open conversation panel shows "They see you differently than when you looked; look again." when a fresh read gives a line of its target another revision and this hook sent no verb since — [rpg-project#1370](https://github.com/KirkDiggler/rpg-project/issues/1370).

## Decided

- The notice is withheld after a verb this hook sends (Attack, DeathSave, Activate, Cast, Speak, Interact, EndTurn, React); the first fresh read after it, and so the echo of its acts, takes the revisions as the new baseline silently — [amendment](https://github.com/KirkDiggler/rpg-project/issues/1370#issuecomment-7271589295).
- The player's own walk may raise it: the route sends the walk and the hook cannot tell it from a stream act, and a creature seeing the player differently after a walk is worth telling — [rpg-project#1370](https://github.com/KirkDiggler/rpg-project/issues/1370).

## Found

- `moveAcceptedRef` in `SessionEncounterView.tsx` and the act funnel call the same `invalidateAuthority()`, so no argument tells them apart — [gap](https://github.com/KirkDiggler/rpg-project/issues/1370#issuecomment-7271589295).
- `npm run test:run` at `9722ef5a` locally: 1 failed (`bundles.test.ts > a bundle that uses itself`), 11944 passed, 31 skipped — [rpg-project#1370](https://github.com/KirkDiggler/rpg-project/issues/1370).

## Mistaken

- The first Test 3 could not fail under proof (b), because her panel was closed at the own read; it now reopens the panel after the answer so the own read lands on an open panel — [rpg-project#1370](https://github.com/KirkDiggler/rpg-project/issues/1370).
