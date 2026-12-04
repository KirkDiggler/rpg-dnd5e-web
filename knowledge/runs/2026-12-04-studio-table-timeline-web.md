# Run — 2026-12-04 — the studio's timeline shows a table game (web)

Slice of [rpg-project#1529](https://github.com/KirkDiggler/rpg-project/issues/1529) (part of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)), on the typed table steps and record audience of [rpg-api#1345](https://github.com/KirkDiggler/rpg-api/pull/1345). Base: `rpg-dnd5e-web` `dev` at `0fb47653`.

## Shipped

- The wire format moves to v0.1.307. The timeline gets a row per game table, each cell carrying that column's table steps in words; selecting a cell draws the table where the machine is drawn, with the column's steps under it, each with who it was told to — [rpg-project#1529](https://github.com/KirkDiggler/rpg-project/issues/1529).
- A saved run keeps each record line's audience and typed table step and reads them back — [rpg-project#1529](https://github.com/KirkDiggler/rpg-project/issues/1529).

## Decided

- The drawing is `TableView`, split out of `TablePanel` (whose tests are unchanged); the studio draws it through the eyes of the step's own audience, so a roller's step shows dice under the cup and the others' shows the cup down — [rpg-project#1529](https://github.com/KirkDiggler/rpg-project/issues/1529).
- "Told to everyone at the table" is said only when an entry's audience is exactly that step's own seats; an empty audience reads "in the record only, told to no one"; a catch that may be shared reads "told to Bob, and whoever shares with Bob" — [rpg-project#1529](https://github.com/KirkDiggler/rpg-project/issues/1529).

## Found

- A table step's record row names its actor under `actor`, so a player's table move begins its own timeline column through the existing run fold without changing `runView.ts` — [rpg-project#1529](https://github.com/KirkDiggler/rpg-project/issues/1529).

## Mistaken

- none observed — [rpg-project#1529](https://github.com/KirkDiggler/rpg-project/issues/1529).
