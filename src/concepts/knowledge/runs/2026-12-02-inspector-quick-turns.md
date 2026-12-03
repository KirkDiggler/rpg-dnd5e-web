## shipped

- The selected prop turns beside its facing field in Layout and 3D; the brush keeps its own next-drop facing. [Slice](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1522)

## decided

- A quick turn adds to the typed angle when there is one, commits only rotation and preserves other pending fields, because exact entry and quick turns are two ways to work on the same value. [Acceptance](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1522)

- A typed delta that cancels the button turn clears only the staged angle: nothing moved, so there is no undo entry. [Review](https://github.com/KirkDiggler/rpg-dnd5e-web/pull/1524#discussion_r4779106267)

## found

- The existing arrange intent already distinguishes a single prop's absolute yaw from a multi-root selection's relative turn; the two views need no separate transform owners. [Rests on](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1522#issuecomment-7364789611)

## mistaken

- A separate move-and-turn toolbar on the 2D map duplicated a visual placement workflow the author uses in 3D. The local cut was parked, not shipped. [Operator walk](https://github.com/KirkDiggler/rpg-dnd5e-web/issues/1522#issuecomment-7364789611)
