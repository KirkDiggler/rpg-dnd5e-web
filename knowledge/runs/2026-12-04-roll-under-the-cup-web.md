# Run — 2026-12-04 — a roll under the cup, the web half

Slice of [rpg-project#1523](https://github.com/KirkDiggler/rpg-project/issues/1523) (part of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)), against the server draft [rpg-api#1341](https://github.com/KirkDiggler/rpg-api/pull/1341). Base: `rpg-dnd5e-web` `dev` at `90e8e1f9`.

## Shipped

- The wire format moves to v0.1.303. My roll shows to me under the cup, another seat's roll shows a cup, the cupped and shown steps have their words, and the client sends Show by itself once the beat has passed — [rpg-project#1523](https://github.com/KirkDiggler/rpg-project/issues/1523).

## Decided

- There is no Show button: the client sends Show after `rollBeatSeconds`, measured from when my Roll was answered, once, with one retry on a too-early refusal; a reload with my roll still under the cup sends it at once — [rpg-project#1523](https://github.com/KirkDiggler/rpg-project/issues/1523).
- Show waits while steps are queued (`behind`), so a queued Shown of my own settles the cup instead of a second Show — [rpg-project#1523](https://github.com/KirkDiggler/rpg-project/issues/1523).

## Found

- With the Roll answer and the Rolled step arriving in either order, the beat can only be measured from the answer if the hook waits while the Roll is still pending — [rpg-project#1523](https://github.com/KirkDiggler/rpg-project/issues/1523).

## Mistaken

- none observed — [rpg-project#1523](https://github.com/KirkDiggler/rpg-project/issues/1523).
