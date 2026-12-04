# Run — 2026-12-03 — table games S7, the table panel

Slice [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473) (S7 of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)). Base: `rpg-dnd5e-web` `dev`.

## Shipped

- The table panel with its seats, dice, controls and d6 die faces, the `useTableMove` and `useTables` hooks (live steps at 700 ms, catch-up at once, a `behind` flag), the Sit down verb on the click-to-act path, refusal sentences, and a refused sit shown to a player not yet seated. The wire pin and the step words shipped in [rpg-dnd5e-web#1534](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1534) — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).

## Decided

- `TablePanel` keeps the dice picker in a child keyed by the active seat and the faces showing, so a new roll starts with nothing picked — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).
- A world creature that also holds a guard seat tries its own interact first and is sat down only when it offers none; a chooser for such a creature is not built — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).

## Found

- The repo has no jest-dom matchers; component tests assert on `textContent`, `disabled` and attributes directly — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).
- The `ci-check` test step runs about nine minutes on this laptop, longer than a foreground tool call may last — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).

## Mistaken

- none observed — [rpg-project#1473](https://github.com/KirkDiggler/rpg-project/issues/1473).
