# Run — 2026-12-03 — Appearance picker width

Fix [rpg-dnd5e-web#1544](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1544), following the normal texture-library delivery.

## Shipped

- Implemented full-width appearance selectors with their labels above; existing selection/reset behavior and coordinate-field layout are unchanged — [issue](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1544).

## Decided

- Kirk requested an inline spacing fix, not mockups or a picker redesign, and accepted the result; scope stays on the existing shared choice component because its long values need the available inspector width — [issue](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1544).

## Found

- The precision grid capped the selector at160px inside a355px row, starting188px from the row's left edge; the browser regression failed before the change and passed afterward at1600px/900px viewports with342px width and6px padding-aligned offset, unchanged selected value and no page errors — [issue](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1544).

## Mistaken

- The initial response treated the request as a broader picker-design discussion; Kirk identified the concrete unused-width problem, which required only the shared label layout and a scoped CSS rule — [issue](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1544).
