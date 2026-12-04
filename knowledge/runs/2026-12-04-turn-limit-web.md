# Run — 2026-12-04 — the turn limit, the web half

Slice of [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530) (part of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)), on [rpg-api#1348](https://github.com/KirkDiggler/rpg-api/pull/1348). Base: `rpg-dnd5e-web` `dev` at `773484fe`.

## Shipped

- The wire format moves to v0.1.307. Turn stays offered under my cup while I may turn: always when the game writes no limit, while `turns_left` is above 0 when it does; my turns left are kept for the hand and only go down; "Turns left this hand: N" shows only when a limit is written — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).

## Decided

- After a turn the cup stays down for another and the auto-Show waits until I press "Done turning" (or no turn is left, or the cup clears), so a seat can turn a second die after the beat; each exit of a Turn keeps its row in the picker's exit table — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).

## Found

- The `turned` flag can no longer say whether another turn is allowed; only an absent or positive `turns_left` can — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).

## Mistaken

- none observed — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).
