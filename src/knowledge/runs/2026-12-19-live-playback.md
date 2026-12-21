# Run — 2026-12-19 — Standalone live timeline

[Web #1633](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1633) of [project #1378](https://github.com/KirkDiggler/rpg-project/issues/1378). Base: `dev` at [d08179c5](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/d08179c5).

## Shipped

- Standalone timeline and five Vitest cases, with no renderer or session integration — [web #1633](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1633).

## Decided

- Keep dependency handles separate from claimed playback reports so a director can attach a late consumer without retaining the played payload — [R2–R3](https://github.com/KirkDiggler/rpg-project/blob/a58cd0d/ideas/live-playback/design.md#law).

## Found

- The studio timeline projects creature history rather than scheduling live playback — [runTimeline.ts](https://github.com/KirkDiggler/rpg-dnd5e-web/blob/d08179c5/src/concepts/encounter-studio/runTimeline.ts).

## Mistaken

- None observed — [scope](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1633).
