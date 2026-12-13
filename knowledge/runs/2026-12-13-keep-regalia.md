# Grand forecourt props

## shipped

- [S6](https://github.com/KirkDiggler/rpg-project/issues/1767) adds Grand Lily Fountain and Heraldic Banner Pillar through the existing generated catalogs. Search for “Lily” or “Heraldic” in Props. [Contract test](../../src/concepts/world-building/keepRegalia.test.ts)

## decided

- Use the approved 10 m width and 7.5 m height at Original. Height scale stretches Y only; [proportional resizing](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1584) is separate. The basin, tiers, lilies, stone and banner have independent texture targets. Both water surfaces retain their authored blue because the vendor declares no albedo texture for either mesh. [Studio acceptance](https://github.com/KirkDiggler/rpg-project/issues/1767#issuecomment-7678378847)

## found

- One fountain and two pillars shared three 512 px texture objects (3 MiB RGBA8 before mipmaps). Native edits, Save/Open and captured Play retained placement isolation. [Walk](https://github.com/KirkDiggler/rpg-project/issues/1767#issuecomment-7678411211) · [private evidence](https://github.com/KirkDiggler/rpg-game-assets/tree/44ed7fea4245b823fea4e309f596854a760ffedd/evidence/keep-regalia-v1)

## mistaken

- I initially checked the candidate catalogs against the older Assets main checkout. Pinned sync assembles runtime files from catalog commits, but the [catalog check](../../scripts/generate-world-asset-catalog.mjs) compares against the selected provider checkout. Use the exact provider commit for that check.
