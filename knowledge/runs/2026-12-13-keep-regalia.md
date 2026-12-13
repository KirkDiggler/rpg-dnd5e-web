# Grand forecourt props

## built

- [S6](https://github.com/KirkDiggler/rpg-project/issues/1767) adds Grand Lily Fountain and Heraldic Banner Pillar through the existing generated catalogs. Search for “Lily” or “Heraldic” in Props. [Contract test](../../src/concepts/world-building/keepRegalia.test.ts)

## decided

- Use the approved 10 m width and 7.5 m height at Original. Height scale stretches Y only; [proportional resizing](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1584) is separate. The basin, tiers, lilies, stone and banner have independent texture targets. Neither static water surface has a texture to override.

## found

- One fountain and two pillars shared three 512 px texture objects (3 MiB RGBA8 before mipmaps). Native edits, Save/Open and captured Play retained placement isolation. [Walk](https://github.com/KirkDiggler/rpg-project/issues/1767#issuecomment-7678411211) · [private evidence](https://github.com/KirkDiggler/rpg-game-assets/tree/a01eac96896c9d410a04d6f731ca3e95977d5530/evidence/keep-regalia-v1)
