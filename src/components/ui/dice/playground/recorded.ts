import type { Roll } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { ReactNode } from 'react';
import { Quaternion, Vector3 } from 'three';
import type { DiePresentation } from './presentation';
import { kinds, type Sides } from './shapes';
import {
  CockedDieError,
  fps,
  landOn,
  maxDice,
  tossPool,
  type Throw,
} from './toss';

interface Reroll {
  index: number;
  before: number;
  after: number;
  label?: string;
  icon?: ReactNode;
}
export interface RollPlan {
  dice: {
    sides: Sides;
    value: number;
    kept: boolean;
    subtract?: boolean;
    presentation?: DiePresentation;
  }[];
  rerolls: Reroll[];
}
export interface Cue extends Reroll {
  start: number;
  lift: number;
  end: number;
}

// The API indexes dice within a term. Flatten exactly once, before presentation.
export function readRoll(
  roll: Pick<Roll, 'terms'>,
  iconFor?: (sourceRef: string) => ReactNode
): RollPlan {
  const plan: RollPlan = { dice: [], rerolls: [] };
  for (const term of roll.terms) {
    const sides = kinds.find((n) => n === term.dieSize);
    if (!sides) throw new Error('Unsupported die');
    const offset = plan.dice.length;
    const check = (value: number) => {
      if (!Number.isInteger(value) || value < 1 || value > sides)
        throw new Error('Invalid face');
    };
    if (!term.rolled.length && (term.rerolls.length || term.keptIndices.length))
      throw new Error('Missing original dice');
    const values = [...(term.rolled.length ? term.rolled : term.faces)];
    const kept = term.keptIndices.length
      ? term.keptIndices
      : values.map((_, i) => i);
    values.forEach((value, i) => {
      check(value);
      plan.dice.push({
        sides,
        value,
        kept: kept.includes(i),
        subtract: term.subtract,
        presentation: term.sourceName ? { reason: term.sourceName } : undefined,
      });
    });
    for (const event of term.rerolls) {
      const { dieIndex, before, after, sourceName, sourceLabel, sourceRef } =
        event;
      if (values[dieIndex] !== before) throw new Error('Inconsistent reroll');
      check(after);
      values[dieIndex] = after;
      plan.rerolls.push({
        index: offset + dieIndex,
        before,
        after,
        label: sourceName || sourceLabel || undefined,
        icon: iconFor?.(sourceRef),
      });
    }
    if (
      term.count !== term.faces.length ||
      kept.length !== term.count ||
      new Set(kept).size !== kept.length ||
      kept.some((index, i) => values[index] !== term.faces[i])
    )
      throw new Error('Inconsistent kept faces');
  }
  if (!plan.dice.length || plan.dice.length > maxDice)
    throw new Error('Unsupported pool size');
  return plan;
}

// A short authored hop, not a new rules roll. Begin at the exact resting pose,
// rotate in flight, and touch down on the same footprint without moving neighbors.
function appendHop(rolls: Throw[], event: Reroll): Cue {
  const die = rolls[event.index];
  const start = die.frames.length - 1;
  const rest = die.frames[start];
  const target = landOn({ ...die, frames: [rest] }, event.after).frames[0];
  const pause = Math.round(fps * 0.85),
    flight = Math.round(fps * 0.68);
  const axis = new Vector3(1, 0, 0.4).normalize();
  for (let frame = 1; frame <= pause + flight; frame++) {
    for (const roll of rolls) {
      if (roll !== die || frame <= pause) {
        roll.frames.push(roll.frames[start]);
        continue;
      }
      const t = (frame - pause) / flight;
      const position = rest.position.clone();
      position.y += 4 * t * (1 - t) * 1.45;
      const progress = t * t * (3 - 2 * t);
      const rotation = new Quaternion()
        .setFromAxisAngle(axis, progress * 2 * Math.PI)
        .multiply(rest.rotation.clone().slerp(target.rotation, progress));
      roll.frames.push({ position, rotation });
    }
  }
  die.value = event.after;
  return { ...event, start, lift: start + pause, end: die.frames.length - 1 };
}

export async function recordedThrow(plan: RollPlan, random = Math.random) {
  const pool = plan.dice.map((d) => d.sides);
  for (let attempt = 0; ; attempt++) {
    try {
      const natural = await tossPool(pool, random);
      const rolls = natural.map((die, i) => ({
        ...landOn(die, plan.dice[i].value),
        presentation: plan.dice[i].presentation,
        subtract: plan.dice[i].subtract,
      }));
      const cues = plan.rerolls.map((event) => appendHop(rolls, event));
      return { rolls, cues, kept: plan.dice.map((d) => d.kept) };
    } catch (error) {
      if (!(error instanceof CockedDieError) || attempt >= 2) throw error;
    }
  }
}
