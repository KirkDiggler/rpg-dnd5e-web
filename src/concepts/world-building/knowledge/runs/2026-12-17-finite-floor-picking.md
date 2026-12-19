# Run — 2026-12-17 — Finite floor picking

[web#1615](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1615) · [Editing profile](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7820416762)

## Shipped

- Rectangular workspace ground tests one local plane hit against the same hex union as the editor — [contract](../../CONTRACT.md#finite-workspace-picking).

## Decided

- KirkDiggler prioritized picking before edit caches. The interaction surface stays finite because empty space beyond its edge must not become a fresh hit — [web#1615](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1615).

## Found

- In the gatehouse export, the 24-move placement sweep fell from 1,456 to 404 ms with the rendered geometry intact — [web#1615](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1615).

## Mistaken

- Filtering the candidate scene down to five roots left the expensive 225,762-triangle floor in the raycast — [isolation](https://github.com/KirkDiggler/rpg-project/issues/1801#issuecomment-7820416762).
