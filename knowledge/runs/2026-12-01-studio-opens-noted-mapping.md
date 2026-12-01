# Run — 2026-12-01 — the studio opens a site whose noted is a mapping

Slice [rpg-project#1380](https://github.com/KirkDiggler/rpg-project/issues/1380). Base: `rpg-dnd5e-web` `dev` at [`916f28fb`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/916f28fb).

## Shipped

- A `noted` that is a mapping is accepted on read and carried as written, in the line reader and in the author builder's writer; the converted castle opens and writes back byte for byte — [rpg-project#1380](https://github.com/KirkDiggler/rpg-project/issues/1380).

## Decided

- The studio does not judge what is inside the mapping (`about`, `as`); the engine does — [rpg-project#1380](https://github.com/KirkDiggler/rpg-project/issues/1380).

## Found

- The author builder's `requiresText` wrote `noted` through `scalar()`, which would have written a mapping as text; the castle round trip never reaches it, only a placement's own lines do — [rpg-project#1380](https://github.com/KirkDiggler/rpg-project/issues/1380).
- `siteNames.ts` collects asked topics only from text `noted`, so a mapping's topic is not offered as a known topic; not changed — [rpg-project#1380](https://github.com/KirkDiggler/rpg-project/issues/1380).

## Mistaken

- none observed
