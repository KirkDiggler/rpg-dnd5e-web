# Run — 2026-12-01 — the machine story S8g a line said to you opens your lines

Slice [rpg-project#1373](https://github.com/KirkDiggler/rpg-project/issues/1373) of story [rpg-project#989](https://github.com/KirkDiggler/rpg-project/issues/989). Base: `rpg-dnd5e-web` `dev` at [`a9128e62`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/a9128e62).

## Shipped

- A live speech act with words, said to this member by someone else, opens the reply panel on the speaker at the next fresh idle read when that speaker offers a line — [rpg-project#1373](https://github.com/KirkDiggler/rpg-project/issues/1373).

## Decided

- One effect with two sources of "who is addressing me" (the row's address, the latest line said to me); a standing address owns the opening, so a line from the same guard causes no second one — [first comment](https://github.com/KirkDiggler/rpg-project/issues/1373#issuecomment-7288199657).
- "Once per line" is keyed on `Speech.utterance`, and every utterance remembered is never remembered twice, so a re-delivery cannot reopen a closed panel — [first comment](https://github.com/KirkDiggler/rpg-project/issues/1373#issuecomment-7288199657).
- A line said while an address stands is spent, even from a different speaker; the address owns the panel — [rpg-project#1373](https://github.com/KirkDiggler/rpg-project/issues/1373).

## Found

- `npm run test:run` at `a9128e62` locally: 1 failed (`bundles.test.ts > a bundle that uses itself`), 11952 passed, 31 skipped — [rpg-project#1373](https://github.com/KirkDiggler/rpg-project/issues/1373).

## Mistaken

- none observed
