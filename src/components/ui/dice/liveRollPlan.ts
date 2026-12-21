import type { ThrowCue } from '@/playback/liveDice';
import { readRoll } from './playground/recorded';

// Stable accents, not a claim about an actor's faction or equipped dice.
const accents = [
  { body: '#224dae', edge: '#7bcaff', ink: '#f2f8ff' },
  { body: '#471f72', edge: '#d4a0ff', ink: '#fff0bc' },
  { body: '#631a30', edge: '#ff9d89', ink: '#fff0df' },
  { body: '#08624f', edge: '#64dfb2', ink: '#ffe6a2' },
  { body: '#291723', edge: '#f15134', ink: '#ffac72' },
];
export function accent(id: string) {
  let hash = 0;
  for (const ch of id) hash = (31 * hash + ch.charCodeAt(0)) >>> 0;
  return accents[hash % accents.length];
}

export function liveRollPlan({ rolls, roller }: ThrowCue) {
  // Join terms, not totals. readRoll then offsets every term-local reroll once.
  const terms = rolls.flatMap((roll) => {
    if (!roll.terms.length && (roll.dice.length || !roll.modifiers.length))
      throw new Error('Missing component history');
    return roll.terms;
  });
  const plan = readRoll({ terms });
  let index = 0;
  for (const term of terms) {
    const attributed = term.sourceName || term.sourceRef || term.sourceLabel;
    const source = term.sourceId || (attributed ? undefined : roller.id);
    const presentation = {
      appearance: source ? accent(source) : undefined,
      owner: source && source === roller.id ? roller.name : undefined,
      reason: term.sourceName || term.sourceLabel || undefined,
    };
    const count = term.rolled.length || term.faces.length;
    for (let i = 0; i < count; i++)
      plan.dice[index++].presentation = presentation;
  }
  return plan;
}
