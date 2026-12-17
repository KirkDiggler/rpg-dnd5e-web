# Run — 2026-12-17 — Loot panel

Slice [rpg-project#1852](https://github.com/KirkDiggler/rpg-project/issues/1852) of story [rpg-project#1824](https://github.com/KirkDiggler/rpg-project/issues/1824). Base: `rpg-dnd5e-web` `dev` at [`144c710a`](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/144c710a000a4c47b0a6738653e732f2a081a94e).

## Shipped

- Pinned generated bindings to `v0.1.320`; choosing an existing body or placement offer now opens a private preview and sends `GetLoot`, not `Loot` — [rpg-project#1852](https://github.com/KirkDiggler/rpg-project/issues/1852).
- Displayed stacks, held props and owned items with the preview's selectable or locked states; confirmation omits `leave` unless selectable items were unchecked, and success closes the panel — [rpg-project#1852](https://github.com/KirkDiggler/rpg-project/issues/1852).
- Observed all 11 new cases red before code and green afterward; 27 Loot offer and refresh controls stayed green — [rpg-project#1852](https://github.com/KirkDiggler/rpg-project/issues/1852#5-tests).

## Decided

- The lead kept Loot enabled for all answered previews, including empty ones; pending reads offer Close only, and pending writes suppress duplicate submits until answered — [amendment 1](https://github.com/KirkDiggler/rpg-project/issues/1852#issuecomment-7799709362).
- The lead kept Loot under the shared action-dock gate, so the client does not offer an off-turn preview — [amendment 2](https://github.com/KirkDiggler/rpg-project/issues/1852#issuecomment-7799756369).

## Found

- All four base facts held; the Node lock resolves the `v0.1.320` tag to the generated bindings commit — [base check](https://github.com/KirkDiggler/rpg-project/issues/1852#issuecomment-7799672175).
- The initial off-turn fixture found the Loot offer but could send neither RPC because the shared dock disabled it before the callback — [dock gate finding](https://github.com/KirkDiggler/rpg-project/issues/1852#issuecomment-7799766350).

## Mistaken

- None observed — [rpg-project#1852](https://github.com/KirkDiggler/rpg-project/issues/1852).

— ui-ux agent (sol), on behalf of KirkDiggler
