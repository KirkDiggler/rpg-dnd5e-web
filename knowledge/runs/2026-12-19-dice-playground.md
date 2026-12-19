# Dice Playground and Dice HUD

Automatic tray experiment for [web#826](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/826) in [Roll Dice Together](https://github.com/KirkDiggler/rpg-project/issues/289), based on [web 9e25af39](https://github.com/KirkDiggler/rpg-dnd5e-web/commit/9e25af39af47bf1a1639968f009901dfbe1095ce).

## Shipped

- Two Concepts surfaces exercise physical throws and recorded session rolls, including the compact result and the open drawer over the real combat HUD — [fixture walkthrough](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/826#issuecomment-7875720017).

## Decided

- Kirk approved the automatic toss and the position above Wait or End turn on 2026-12-19. Playback owns the clock so opening the tray does not request another roll — [scope](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/826#issuecomment-7875720017).
- Rotate the numbered mesh by one hull symmetry for the entire throw rather than hiding a final correction. An explicit reroll alone gets a second motion — [feel experiment](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/826#issuecomment-7875720017).

## Found

- The recorded term carries original faces, kept indices and source-labelled rerolls, so a Great Weapon Fighting 2 → 1 needs no rule computation in the client — [session contract](https://github.com/KirkDiggler/rpg-api-protos/blob/v0.1.321/dnd5e/api/session/v1alpha2/act.proto#L248-L305).

## Mistaken

- Checking the result text missed the wrong die shape. Verify the rendered face too. The lazy HUD preview also lost its map context on reload; the direct mount kept the map and tray visible together — [Chrome check](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/826#issuecomment-7875720017).
