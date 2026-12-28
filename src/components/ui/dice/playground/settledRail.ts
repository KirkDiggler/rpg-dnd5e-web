import { Vector3 } from 'three';
import { uprightFace } from './numberedDie';
import { halfDepth, halfWidth, radius } from './toss';
import type { Playback } from './TossTray';

export const railWidth = 2.1;

// This is a display layout, not a second simulation. Reserve three stable
// positions so the d20 stays put when a contribution joins it.
export function settledRail(previous: readonly Playback[]) {
  const dice = previous.flatMap(({ rolls, kept }) =>
    rolls.map((roll, i) => ({ roll, kept: kept?.[i] !== false }))
  );
  const columns = Math.max(1, Math.ceil(dice.length / 5));
  const rows = Math.max(3, Math.ceil(dice.length / columns));
  const width = railWidth / columns,
    depth = (2 * halfDepth) / rows;
  const scale = Math.min(0.8, (Math.min(width, depth) * 0.9) / (2 * radius));
  return dice.map(({ roll, kept }, i) => {
    const { upright, height } = uprightFace(roll.sides, roll.value);
    const position = new Vector3(
      -halfWidth + width * (Math.floor(i / rows) + 0.5),
      height * scale,
      -halfDepth + depth * ((i % rows) + 0.5)
    );
    return { roll, kept, scale, position, rotation: upright };
  });
}
