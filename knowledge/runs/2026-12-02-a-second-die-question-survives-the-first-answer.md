# Run — 2026-12-02 — a second die question survives the first answer

Slice [rpg-project#1414](https://github.com/KirkDiggler/rpg-project/issues/1414) (a slice of [rpg-project#989](https://github.com/KirkDiggler/rpg-project/issues/989)). Base: `rpg-dnd5e-web` `dev` at `4e5d9cb5`.

## Shipped

- The React reply and the moved-on refusal clear the held roll window only when its offer ref is the answered declaration's `reaction.ref`; a window received for another offer while the call was in flight is kept and drawn — [rpg-project#1414](https://github.com/KirkDiggler/rpg-project/issues/1414).

## Decided

- The key is the offer ref, because the wire has no window id and `ReactResponse` names no window; two offers sharing a ref would need a window id on the wire, a later wire slice — [rpg-project#1414](https://github.com/KirkDiggler/rpg-project/issues/1414).
- An answered declaration with no `reaction.ref` clears nothing, since the rule is "only if its offer ref is the answered one" — [rpg-project#1414](https://github.com/KirkDiggler/rpg-project/issues/1414).

## Found

- Beat-first, the dock does not stick on "settling" in the test; it draws the second question with its name and buttons but without its numbers, because the reply erased them — [rpg-project#1414](https://github.com/KirkDiggler/rpg-project/issues/1414).

## Mistaken

- none observed — [rpg-project#1414](https://github.com/KirkDiggler/rpg-project/issues/1414).
