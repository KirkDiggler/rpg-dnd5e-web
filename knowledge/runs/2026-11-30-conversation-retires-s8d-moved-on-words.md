# Run — 2026-11-30 — Conversation retires S8d moved-on words

Slice [rpg-project#1368](https://github.com/KirkDiggler/rpg-project/issues/1368) of story [rpg-project#989](https://github.com/KirkDiggler/rpg-project/issues/989). Base: `rpg-dnd5e-web` `dev` at [`82642a4e`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/82642a4e).

## Shipped

- `CONVERSATION_MOVED_ON_MESSAGE` is replaced by `SPEAK_MOVED_ON_MESSAGE` (a Speak reply) and `MOVED_ON_MESSAGE` (an Interact reply and a roll answer); the three uses and three pinned test lines take the words for their use — [rpg-project#1368](https://github.com/KirkDiggler/rpg-project/issues/1368).

## Decided

- The notice stays fixed words keyed on the code alone, never read from the refusal's message, because `ABORTED` is answered for more than one cause and not every message is a sentence for a player — [amendment on rpg-project#1368](https://github.com/KirkDiggler/rpg-project/issues/1368).
- The Speak words are the session's sentence copied by hand: "They see you differently than when you looked; look again."; the other uses say "That has changed since you looked; look again." — [rpg-project#1368](https://github.com/KirkDiggler/rpg-project/issues/1368).

## Found

- Three tests mock an `ABORTED` refusal with a short technical message and one asserts the notice does not contain it, so a notice read from the message contradicts them — [gap on rpg-project#1368](https://github.com/KirkDiggler/rpg-project/issues/1368#issuecomment-7270187186).
- `world-building/bundles.test.ts` "a bundle that uses itself" overflows the stack on this machine on clean `dev` — [rpg-project#1368](https://github.com/KirkDiggler/rpg-project/issues/1368).

## Mistaken

- The issue's first design read the server's message; the gap report stopped it before any code — [rpg-project#1368](https://github.com/KirkDiggler/rpg-project/issues/1368#issuecomment-7270187186).
