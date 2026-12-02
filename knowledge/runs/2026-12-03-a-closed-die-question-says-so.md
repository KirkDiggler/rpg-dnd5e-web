# Run — 2026-12-03 — a die question that closes unanswered says so

Slice [rpg-project#1446](https://github.com/KirkDiggler/rpg-project/issues/1446) (a slice of [rpg-project#989](https://github.com/KirkDiggler/rpg-project/issues/989)). Base: `rpg-dnd5e-web` `dev` at `a1d46c08`.

## Shipped

- A die question the player was shown that goes away without an answer raises one line, "The <offer name> question closed.", through the existing `changedOptionNotice` — [rpg-project#1446](https://github.com/KirkDiggler/rpg-project/issues/1446).

## Decided

- The line is said only for a question whose React row was seen, and never for an offer answered since the last roll-window beat, keyed by offer ref like `rollWindowAnswered` — [rpg-project#1446](https://github.com/KirkDiggler/rpg-project/issues/1446).
- An existing notice is kept over the new line, so a refusal is never hidden by it — [rpg-project#1446](https://github.com/KirkDiggler/rpg-project/issues/1446).
- The line gives no reason and no word about the roll, because the wire carries none — [rpg-project#1446](https://github.com/KirkDiggler/rpg-project/issues/1446).

## Found

- The notice's kicker reads "Action changed" and is not tuned to this line; left as it is — [rpg-project#1446](https://github.com/KirkDiggler/rpg-project/issues/1446).

## Mistaken

- none observed — [rpg-project#1446](https://github.com/KirkDiggler/rpg-project/issues/1446).
