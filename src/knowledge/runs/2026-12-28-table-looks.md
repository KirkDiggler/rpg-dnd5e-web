# Run — 2026-12-28 — Table looks

UI/UX [#1658](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1658) on `feat/table-dice` at [af855534](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/af855534e859473223f08da4a54790a3cf55515f).

## Shipped

- Shared board previews of timber and carved stone with matching floors in the shape bench and recorded panel — [#1665](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1665).

## Decided

- KirkDiggler chose muted rectangular furniture and floors only on 2026-12-28 because the same table should remain recognizable as seats change. Seat six or eight with two or three per long edge and one at each end; keep the viewer near — [ruling](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1658#issuecomment-8169081381).
- Use original SVG and CSS rather than distributing licensed models; keep selection in Concepts and default to felt because author wiring belongs to [#1659](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1659#issuecomment-8169667207).
- Reserve the center for the cup. Put the pot at 30%, lift it to 28% and scale seats to 72% at widths up to 640px for clearance. Drop the floor and surface in Compact because it renders a summary rather than furniture — [review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1665#pullrequestreview-6540984354).

## Found

- Label and hand-flow tests alone miss a reversed viewer edge and an incorrect surface attribute — [placement probe](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1665#discussion_r5082676108).

## Mistaken

- The first local gate exceeded the ten-minute command limit during tests; the retry with a longer limit passed — [#1665](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1665).
- The resting cup cleared the pot, but the lifted rim intersected it after Roll at 390px — [phone probe](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1665#discussion_r5082676105).
