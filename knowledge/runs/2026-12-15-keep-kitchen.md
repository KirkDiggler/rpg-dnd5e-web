# Kitchen and pantry in Studio

## shipped

- [S10](https://github.com/KirkDiggler/rpg-project/issues/1820) adds 280 cards to the Studio candidate: 781 generated world assets and 832 selectable entries overall. [Private proof](https://github.com/KirkDiggler/rpg-game-assets/tree/33a4fa89c7f8f915dff5496d090d8f9ef7a1db95/evidence/keep-kitchen-1820)

## decided

- The [selection test](../../src/concepts/world-building/keepKitchen.test.ts) checks the approved model and thumbnail pairs, one card and binding per ref, and absence of only the 64 remapped item aliases. The material catalog accepts props and env, so only those new item suggestions become props. Leave unrelated items alone. Lab controls stay local because this batch changes the catalog, not review decisions.

## found

- The [isolated gallery](https://github.com/KirkDiggler/rpg-project/issues/1820#issuecomment-7752778208) loaded in 7.017 s. With all 280 models visible, SwiftShader median/p95 was 150/166.6 ms versus 66.7/83.4 ms hidden. These are software-renderer results, not hardware frame rates.

## mistaken

- Runtime file size is not decoded texture cost. The 45,913,000 bytes of GLBs contain 280 maps that decode to 280 MiB before mipmaps. The [walk](https://github.com/KirkDiggler/rpg-project/issues/1820#issuecomment-7755568855) checks editing and persistence on a separate copy, not the author's keep.
- The standalone palette was not bounded like Studio’s. At 832 entries [six tests timed out in CI](https://github.com/KirkDiggler/rpg-dnd5e-web/actions/runs/49693420609/job/153072604515) under runner load. [Web #1604](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1604) compares the same two suites with and without paging. Both standalone editors now use Studio’s 48-card page and still search all entries.
