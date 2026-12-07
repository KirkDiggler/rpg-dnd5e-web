## shipped

- The Timeline's landing panel draws the whole list a pick came from, the picked row marked in words, each row's served held and loaded; the Machine tab marks the state in force and opens its lists. [PR](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1559)

## decided

- Draw only served words: conditions are labelled "when:" and the numbers "numbers read:", never a cause ("because") or a pronoun for a creature, since the record serves the picked row's conditions and the draw, not why the row was chosen. [Review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1559#pullrequestreview-6230717460)
- Join a read-back row sentence to the record's row by the index the statement's own path serves (the trailing `[N]`), never by counting statements; a path with no index leaves the sentence out. [Review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1559#pullrequestreview-6230717460)

## found

- The engine writes a list's `table` beat once, the first time the list answers, so a later pick (or an aged-out record) can lack it; the panel then says the list's rows are not on this record and draws only what the `answered` beat serves. [Review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1559#pullrequestreview-6230717460)
- A bundle's inner rows that were not picked have no sentence of their own in the record (only inside the entry's long read-back sentence); a per-row `words` on the `table` beat would serve it. [PR](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1559)
- The live view joins the current draft's read-back to a run whose list key names its version (`behavior/11:...`): a list edited after the run shows today's sentence beside the old draw. The read-back does not say its version, so this stands as a known limit. [Review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1559#pullrequestreview-6230717460)

## mistaken

- The first cut said "0 rows" for a list whose table beat was missing, and matched sentences to rows by counting; a reversed-order mutant survived because only a one-row list was tested. A two-row list with reversed statements now pins it. [Review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1559#pullrequestreview-6230717460)
