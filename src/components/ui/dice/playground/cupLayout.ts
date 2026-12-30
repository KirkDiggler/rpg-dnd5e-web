import { Vector3 } from 'three';
import type { Playback } from './TossTray';
import { uprightFace } from './numberedDie';
import type { DiePresentation } from './presentation';
import type { Sides } from './shapes';

// The dice have already landed when the owner peeks. A turn changes a face
// in its existing slot, and a public Show does not roll the dice again.
export function cupLayout(
  sides: Sides,
  values: readonly number[],
  presentation?: DiePresentation
): Playback {
  return {
    start: 0,
    duration: 0,
    rolls: values.map((value, i) => {
      const { upright, height } = uprightFace(sides, value);
      const row = values.length > 3 && i >= 3;
      const n = row ? values.length - 3 : Math.min(values.length, 3);
      const x = ((row ? i - 3 : i) - (n - 1) / 2) * 1.56;
      return {
        sides,
        value,
        presentation,
        frames: [
          {
            position: new Vector3(
              x,
              height,
              values.length > 3 ? (row ? 0.77 : -0.77) : 0
            ),
            rotation: upright,
          },
        ],
      };
    }),
  };
}
