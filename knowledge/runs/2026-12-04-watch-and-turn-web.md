# Run — 2026-12-04 — watch, turn and spotted, the web half

Slice of [rpg-project#1524](https://github.com/KirkDiggler/rpg-project/issues/1524) (part of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)), against the server draft [rpg-api#1342](https://github.com/KirkDiggler/rpg-api/pull/1342). Stacked on the cup draft [rpg-dnd5e-web#1543](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1543).

## Shipped

- The wire format moves to v0.1.304. A Watch button, a die-turn affordance under my own cup with a face picker that holds the auto-Show, and quiet lines for my watch, my turn and a turn I spotted — [rpg-project#1524](https://github.com/KirkDiggler/rpg-project/issues/1524).

## Decided

- Only my own seat's `watching` and `turned` flags are read; another seat's flags change nothing on my screen — [rpg-project#1524](https://github.com/KirkDiggler/rpg-project/issues/1524).
- The face picker holds the auto-Show with no client cap: the server's slow mark is how the table notices a long palm — [rpg-project#1524](https://github.com/KirkDiggler/rpg-project/issues/1524).

## Found

- A picker left open when my cup clears would hold the next roll's Show unless it closes with the cup, which a test now pins — [rpg-project#1524](https://github.com/KirkDiggler/rpg-project/issues/1524).

## Mistaken

- none observed — [rpg-project#1524](https://github.com/KirkDiggler/rpg-project/issues/1524).
