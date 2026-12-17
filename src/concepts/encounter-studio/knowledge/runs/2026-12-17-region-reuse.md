# Run — 2026-12-17 — Region presentation lifetime

[web#1616](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1616) · [Editing profile](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7820416762)

## Shipped

- Layout and the room list use one overview. Unchanged boundaries survive cloned edits; unresolved shapes disappear — [web#1616](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1616).

## Decided

- Keep the previous presentation only, not history. Authored order matters to the colour collision walk; coordinate equality, not count, determines whether a shape is current — [web#1616](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1616).

## Found

- The same seven-cell stroke's warm median to the second animation callback fell from 468 to 324 ms; its Undo fell from 322 to 161 ms — [web#1616](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1616).

## Mistaken

- Memoizing the entire resolution array did not protect a single unchanged shape when history cloned the draft — [profile](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7820416762).
