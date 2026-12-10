import { formatMoney } from '@/utils/money';
import {
  TableStepKind,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { influenceWords, termDiceText } from '../combat-experience/describeAct';
import { speakSkillName } from '../combat-experience/speakOptions';

export interface TableStepLine {
  eyebrow: string;
  headline: string;
  detail: string;
  tone: 'neutral' | 'success' | 'turn';
}

/** The roll's own breakdown, as the roll states it; its total is already in the line. */
function rollWords(roll: TableStepAct['roll']): string {
  if (!roll) return '';
  return [
    roll.expression,
    roll.dice.length > 0 ? `dice ${roll.dice.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * A save's working, for the saver alone: the roll's breakdown as the roll
 * states it, with the pool as rolled when it rolled more dice than it kept
 * (`15 of 15, 15`, as a roll is drawn elsewhere) and the advantage or
 * disadvantage that shaped it, by the source's own name.
 */
function saveWorkingWords(roll: TableStepAct['roll']): string {
  if (!roll) return '';
  const pooled = roll.terms.some((t) => t.rolled.length > t.faces.length);
  const dice = pooled
    ? `dice ${roll.terms.map(termDiceText).join(', ')}`
    : roll.dice.length > 0
      ? `dice ${roll.dice.join(', ')}`
      : '';
  return [roll.expression, dice, influenceWords(roll)]
    .filter(Boolean)
    .join(' · ');
}

/** The skill the turn is made with, from the cheat the table lists. */
function turnSkill(step: TableStepAct): string {
  const cheat = step.table?.cheats.find((c) => c.kind === 'turn');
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
  // A watch or a turn is drawn only when the step is about me.
  const isMine = !!id && id === options.viewer;
  const faces = step.faces.length > 0 ? step.faces.join(', ') : 'no dice';
  const coins = formatMoney(step.amountCopper);
  const line = (
    headline: string,
    detail = '',
    tone: TableStepLine['tone'] = 'neutral'
  ): TableStepLine => ({ eyebrow: 'Table', headline, detail, tone });

  switch (step.kind) {
    case TableStepKind.SAT:
      return line(`${who} sits down at the table`);
    case TableStepKind.LEFT:
      return line(`${who} leaves the table`);
    case TableStepKind.SAT_OUT:
      return line(`${who} sits out the next hand`);
    case TableStepKind.SAT_IN:
      return line(`${who} will be dealt in`);
    case TableStepKind.DEALT:
      return line(`${who} deals a hand`, `Pot ${coins}`);
    case TableStepKind.TURN:
      return line(`${who}'s turn`, '', 'turn');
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
      return line(
        `You are watching the table. Perception ${total}.`,
        rollWords(step.roll)
      );
    }
    case TableStepKind.TURNED: {
      if (!isMine) return null;
      const total = step.roll?.total ?? step.total;
      const skill = turnSkill(step);
      return line(
        `You turn a ${step.fromFace} to a ${step.toFace}. ${skill ? `${skill} ${total}` : `Roll ${total}`}.`,
        rollWords(step.roll)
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
      return line(`You ${step.move}: ${total}`, saveWorkingWords(step.roll));
    }
    // The marker's own step: only the marker's line, and no roll is read.
    case TableStepKind.WATCH_NEXT:
      return isMine
        ? line('You marked a watch for the next hand') // (placeholder)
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
    case TableStepKind.PAID:
      return line(`${who} wins ${coins}`, '', 'success');
    case TableStepKind.SETTLED:
      return line('The hand is over');
    case TableStepKind.VOIDED:
      return line('No one takes the pot', `${coins} carries to the next hand`);
    case TableStepKind.BUTTON:
      return line(`The button passes to ${id ? who : 'the next seat'}`);
    default:
      return null;
  }
}
