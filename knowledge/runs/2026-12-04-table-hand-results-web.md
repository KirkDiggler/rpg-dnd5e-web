# Run — 2026-12-04 — table games S11, a hand's result and the hands of the sitting (web)

Slice R4 of [rpg-project#1513](https://github.com/KirkDiggler/rpg-project/issues/1513) (part of [rpg-project#1458](https://github.com/KirkDiggler/rpg-project/issues/1458)), with the web half of [rpg-project#1504](https://github.com/KirkDiggler/rpg-project/issues/1504). Base: `rpg-dnd5e-web` `dev` at `a77fae81`.

## Shipped

- The wire format moves to v0.1.302. The panel shows a hand's result once the last queued step has played (the winner's words, every seat's dice and total, a Winner badge), Deal reads "Deal the next hand" under a result, and "Hands this sitting" lists the kept hands, read on open and after a settle has played — [rpg-project#1513](https://github.com/KirkDiggler/rpg-project/issues/1513).
- A refusal shows the server's own sentence when it carries one, with the `[code]` and sentinel words removed; the pattern table is the fallback for the older engine's text — [rpg-project#1504](https://github.com/KirkDiggler/rpg-project/issues/1504).

## Decided

- The result and the hands list read the numbers the server sent: a winner's total off that seat, a share off `paid`, the carry off `carryCopper`; what cannot be read is left out and the detail says "Part of this result could not be read" — [rpg-project#1513](https://github.com/KirkDiggler/rpg-project/issues/1513).
- A message is taken to carry a server sentence only when it names no package or member id and its last segment is a capitalised sentence with closing punctuation; anything else goes to the pattern table — [rpg-project#1504](https://github.com/KirkDiggler/rpg-project/issues/1504).

## Found

- `formatMoney` reads 60 copper as "1 ep 1 sp", so a 6 sp pot prints that way in the result and the list — [rpg-project#1513](https://github.com/KirkDiggler/rpg-project/issues/1513).

## Mistaken

- none observed — [rpg-project#1513](https://github.com/KirkDiggler/rpg-project/issues/1513).
