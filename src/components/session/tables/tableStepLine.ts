import { formatMoney } from '@/utils/money';
import {
  TableStepKind,
  type Roll,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { rollFormula } from '../combat-experience/describeAct';
import { speakSkillName } from '../combat-experience/speakOptions';
import { wordFor } from './gameWords';

export interface TableStepLine {
  eyebrow: string;
  headline: string;
  detail: string;
  tone: 'neutral' | 'success' | 'turn';
  /**
   * The working of a roll that reached this viewer (a watch, a turn or a save
   * of their own), for the same renderers a combat roll goes through. Absent
   * for every other step and for a step with no roll.
   */
  roll?: Roll;
  /** The roll's formula line, as `rollFormula` writes a combat roll's. */
  formula?: string;
}

/** The skill the turn is made with, from the cheat the table lists. */
export function turnSkill(step: TableStepAct): string {
  const turns = step.table?.cheats.filter((c) => c.kind === 'turn') ?? [];
  // TURNED currently has no move identifier. Never guess among several cheats.
  const cheat = turns.length === 1 ? turns[0] : undefined;
  return cheat?.skill ? speakSkillName(cheat.skill) : '';
}

/**
 * The words for one table step. Every number is the server's: faces,
 * total and amount print as sent.
 */
export function tableStepLine(
  step: TableStepAct,
  name: (memberId: string) => string,
  options: { viewer?: string } = {}
): TableStepLine | null {
  // A step may name no seat and no mover; the line still reads as a sentence.
  const id = step.seatMemberId || step.by?.id || '';
  const who = id ? name(id) : 'Someone';
  // The game's own names, from the table the step carries.
  const words = step.table?.game?.words;
  const hand = wordFor(words, 'hand', 'one', 'hand');
  const pot = wordFor(words, 'pot', 'one', 'pot');
  // A watch or a turn is drawn only when the step is about me.
  const isMine = !!id && id === options.viewer;
  const faces = step.faces.length > 0 ? step.faces.join(', ') : 'no dice';
  const coins = formatMoney(step.amountCopper);
  const line = (
    headline: string,
    detail = '',
    tone: TableStepLine['tone'] = 'neutral'
  ): TableStepLine => ({ eyebrow: 'Table', headline, detail, tone });
  // The viewer's own working: the roll and its formula, never words of ours.
  const worked = (headline: string, label: string): TableStepLine => ({
    ...line(headline),
    ...(step.roll
      ? { roll: step.roll, formula: rollFormula(label, step.roll, '') }
      : {}),
  });

  switch (step.kind) {
    case TableStepKind.SAT:
      return line(`${who} sits down at the table`);
    case TableStepKind.LEFT:
      return line(`${who} leaves the table`);
    case TableStepKind.SAT_OUT:
      return line(`${who} sits out the next ${hand}`);
    case TableStepKind.SAT_IN:
      return line(`${who} will be dealt in`);
    case TableStepKind.DEALT:
      return line(
        `${who} deals ${wordFor(words, 'hand', 'a', 'a hand')}`,
        // A table with no stake and an empty pot has no pot to name.
        step.table?.stakeCopper === 0 && step.amountCopper === 0
          ? ''
          : `${wordFor(words, 'pot', 'one', 'Pot', true)} ${coins}`
      );
    case TableStepKind.TURN:
      return line(
        `${who}'s ${wordFor(words, 'turn', 'one', 'turn')}`,
        '',
        'turn'
      );
    case TableStepKind.ROLLED:
      return line(`${who} rolls ${faces}`);
    case TableStepKind.CUPPED:
      return line(`${who} rolls under the cup`);
    case TableStepKind.SHOWN:
      return line(
        `${who} shows ${faces}`,
        step.slow ? `${who} took a while to lift the cup` : ''
      );
    // The next three reach only the seat they are about (a watch, a turn), or
    // the seat that saw a turn; they are never drawn for anyone else.
    case TableStepKind.WATCHED: {
      // Only my own watch is drawn; another seat's step draws nothing.
      if (!isMine) return null;
      const total = step.roll?.total ?? step.total;
      return worked(
        `You are watching the table. Perception ${total}.`,
        'Perception'
      );
    }
    case TableStepKind.TURNED: {
      if (!isMine) return null;
      const total = step.roll?.total ?? step.total;
      const skill = turnSkill(step);
      return worked(
        `You turn a ${step.fromFace} to a ${step.toFace}. ${skill ? `${skill} ${total}` : `Roll ${total}`}.`,
        skill || 'Roll'
      );
    }
    case TableStepKind.SPOTTED: {
      // I am told who saw it: myself, or a friend whose sight reached me. A
      // spot with no spotter named, or one about my own turn, draws nothing.
      const spotter = step.spotterMemberId;
      if (!spotter || (id && id === options.viewer)) return null;
      const saw = spotter === options.viewer ? 'You' : name(spotter);
      return line(`${saw} saw ${who} turn a die.`);
    }
    // A save: the total is public and carries no working; the working is the
    // saver's alone and is drawn only from SAVE_WORKING, from its own roll.
    case TableStepKind.SAVED:
      return line(`${who} ${step.move}: ${step.total}`);
    case TableStepKind.SAVE_WORKING: {
      if (!isMine) return null;
      const total = step.roll?.total ?? step.total;
      return worked(`You ${step.move}: ${total}`, step.move);
    }
    // The marker's own step: only the marker's line, and no roll is read.
    case TableStepKind.WATCH_NEXT:
      return isMine
        ? line(`You marked a watch for the next ${hand}`) // (placeholder)
        : null;
    case TableStepKind.KEPT:
      return line(
        `${who} keeps ${faces}`,
        step.done ? `Final total ${step.total}` : `Total so far ${step.total}`
      );
    // A seat's own choice to go out.
    case TableStepKind.FOLDED:
      return line(`${who} folds`);
    // Put out because its move failed: the seat and the move's name, never a roll.
    case TableStepKind.OUT:
      return line(`${who} is out (${step.move})`);
    // A group's rolls combined into one result. The server decides who won and
    // whether the target was met; the screen reads both and compares nothing.
    case TableStepKind.GROUP_RESOLVED: {
      const detail = `Needed ${step.target}: ${step.met ? 'made it' : 'not enough'}`;
      const tone = step.met ? 'success' : 'neutral';
      // A winner means one roll was kept; no winner means a total, or nobody
      // rolled. A method this screen does not know reads by whether it has one.
      if (step.seatMemberId) {
        return line(`${who} won the roll: ${step.total}`, detail, tone);
      }
      if (step.method === 'best') return line('Nobody rolled', detail, tone);
      return line(`The group rolled ${step.total} together`, detail, tone);
    }
    case TableStepKind.PAID:
      return line(`${who} wins ${coins}`, '', 'success');
    case TableStepKind.SETTLED:
      return line(`The ${hand} is over`);
    case TableStepKind.VOIDED:
      return line(
        `No one takes the ${pot}`,
        `${coins} carries to the next ${hand}`
      );
    case TableStepKind.BUTTON:
      return line(
        `The ${wordFor(words, 'button', 'one', 'button')} passes to ${id ? who : 'the next seat'}`
      );
    default:
      return null;
  }
}
