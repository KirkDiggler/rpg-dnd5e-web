# Run — 2026-12-18 — Region palettes S1–S2

[Region palettes](https://github.com/KirkDiggler/rpg-project/issues/1873) on [Web dev](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/c4f85686aa87b6cfa495baf53341451ff00f0660).

## Shipped

- Region palettes retain exact finishes in the site. Personal collections copy selections between regions without linking placements to a shelf — [S1](https://github.com/KirkDiggler/rpg-project/issues/1874).
- Studio inspects and compares installed models in Asset Library, with optional loopback-only search enrichment — [S2](https://github.com/KirkDiggler/rpg-project/issues/1883).

## Decided

- KirkDiggler, 2026-12-18: the ballroom bar can use Tavern Essentials without a matching region name; copy chosen looks instead of subscribing to collection changes — [brief](https://github.com/KirkDiggler/rpg-project/blob/2db3e8f/ideas/world-add-ons/prop-collections.md).
- KirkDiggler, 2026-12-18: inspect outside the placement sidebar and keep both map tabs available — [navigation](https://github.com/KirkDiggler/rpg-project/issues/1883#issuecomment-7856190112).

## Found

- 832 installed entries resolved 3,882 local looks; the search adapter is not required to render a saved alternate — [early view](https://github.com/KirkDiggler/rpg-project/issues/1883#issuecomment-7856034247).

## Mistaken

- Placement previews took a model ref alone. Looking up the selected material only at commit time left the ghost on Original; both preview paths now take the chosen overrides — [S1 verification](https://github.com/KirkDiggler/rpg-project/issues/1874#issuecomment-7850551981).
