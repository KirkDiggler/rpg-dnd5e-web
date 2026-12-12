# Run — 2026-12-13 — A save reads saved or failed

Slice [rpg-project#1756](https://github.com/KirkDiggler/rpg-project/issues/1756) of lane [rpg-project#1670](https://github.com/KirkDiggler/rpg-project/issues/1670). Base: `rpg-dnd5e-web` `dev` at [6c2c7d2d](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/6c2c7d2dd83d98fec65bb412db39226b4d7500a4).

## Shipped

- Standalone save detail and toast use `saved` or `failed the save`; save formulas, folded breakdowns and the ward save readout fallback use `saved` or `failed` wherever they had said `beaten` or `not beaten`. No wire, pin, dice behavior or check wording changed — [rpg-project#1756](https://github.com/KirkDiggler/rpg-project/issues/1756).

## Decided

- A save's verdict reads saved or failed everywhere it is drawn · options: beaten and not beaten (a check's words) · because: the operator's words, and a spell's save already read so · [rpg-project#1756](https://github.com/KirkDiggler/rpg-project/issues/1756).

## Found

- `formatRollFormula` already had `CAST_VERDICT`; now standalone and ability saves use it, as do the fallback for casts without an explicit outcome and death save rolls with a wire verdict; explicit cast/ward outcome words and the death-save tally stay put — [rpg-project#1756](https://github.com/KirkDiggler/rpg-project/issues/1756).
- The story builder and act form both used the generic roll breakdown. They now carry the selected roll's save kind; an activation whose displayed roll is a non-save result still says `beaten` or `not beaten`. The recent ward save card also uses save words when a missing or unaligned expression sends it through the breakdown — [rpg-project#1756](https://github.com/KirkDiggler/rpg-project/issues/1756).
- The wording regressions failed on the old copy (12 failures), then 135 focused tests passed, including unchanged stealth and non-save checks. Format, lint, typecheck, build and both build guards passed; the full suite's only failures were the same 12 across five Node 22.16.0 script files, with `ERR_UNKNOWN_FILE_EXTENSION` — [baseline evidence](https://github.com/KirkDiggler/rpg-project/issues/1724#issuecomment-7604895440).

## Mistaken

- None observed — [rpg-project#1756](https://github.com/KirkDiggler/rpg-project/issues/1756).
