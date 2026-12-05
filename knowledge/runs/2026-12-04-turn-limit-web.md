# Run — 2026-12-04 — the turn limit, the web half

Slice of [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530) (part of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)), on [rpg-api#1348](https://github.com/KirkDiggler/rpg-api/pull/1348). Base: `rpg-dnd5e-web` `dev` at `773484fe`.

## Shipped

- The wire format moves to v0.1.307. Turn stays offered under my cup while I may turn: always when the game writes no limit, while `turns_left` is above 0 when it does; my turns left are kept for the hand and only go down; "Turns left this hand: N" shows only when a limit is written — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).

## Decided

- The beat restarts after each turn (one beat, at least 600 ms, later), unless the picker opens again; at a limit reached the Show goes as after a single turn; there is no button to end a turn, because a cheater must not be able to dawdle into looking slow by another name — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).

## Found

- The `turned` flag can no longer say whether another turn is allowed; only an absent or positive `turns_left` can — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).

## Mistaken

- none observed — [rpg-project#1530](https://github.com/KirkDiggler/rpg-project/issues/1530).
