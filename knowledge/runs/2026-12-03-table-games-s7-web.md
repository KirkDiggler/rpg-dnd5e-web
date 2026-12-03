# Run — 2026-12-03 — table games S7, the table panel

Slice [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473) (S7 of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)). Base: `rpg-dnd5e-web` `dev`.

## Shipped

- The wire format moves to v0.1.300 (the tag with `TableStepAct`), with `useTableMove`, `useTables` (live steps, catch-up), the pure table state, the step words, the four act switches, the Sit down verb on the click-to-act path and the table panel with its seats, dice, controls and d6 die faces — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).

## Decided

- `TablePanel` keeps the dice picker in a child keyed by the active seat and the faces showing, so a new roll starts with nothing picked — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).

## Found

- The repo has no jest-dom matchers; component tests assert on `textContent`, `disabled` and attributes directly — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).
- The `ci-check` test step runs about nine minutes on this laptop, longer than a foreground tool call may last — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).

## Mistaken

- none observed — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).
