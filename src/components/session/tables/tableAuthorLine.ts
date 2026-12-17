import { formatMoney } from '@/utils/money';
import {
  TableStepKind,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { speakSkillName } from '../combat-experience/speakOptions';
import { wordFor, type GameWords } from './gameWords';
import { tableStepLine, type TableStepLine } from './tableStepLine';

/**
 * One table step in words, for the author. The studio shows everything, so
 * a watch, a turn, a compare and a spot are said in the third person, with
 * every number as the record holds it. A kind it cannot name is said so; it
 * is never skipped.
 */
export function authorStepLine(
  step: TableStepAct,
  name: (memberId: string) => string
): TableStepLine {
  const id = step.seatMemberId || step.by?.id || '';
  const who = id ? name(id) : 'Someone';
  const words = step.table?.game?.words;
  const hand = wordFor(words, 'hand', 'one', 'hand');
  const line = (headline: string, detail = ''): TableStepLine => ({
    eyebrow: 'Table',
    headline,
    detail,
    tone: 'neutral',
  });
  const rollWords = step.roll
    ? [
        step.roll.expression,
        step.roll.dice.length > 0 ? `dice ${step.roll.dice.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  switch (step.kind) {
    case TableStepKind.WATCHED:
      return line(
        `${who} watches the table. Perception ${step.roll?.total ?? step.total}.`,
        rollWords
      );
    case TableStepKind.TURNED: {
      const cheat = step.table?.cheats.find((c) => c.kind === 'turn');
      const skill = cheat?.skill ? speakSkillName(cheat.skill) : 'Roll';
      const die = step.die > 0 ? ` (die ${step.die})` : '';
      return line(
        `${who} turns a ${step.fromFace} to a ${step.toFace}${die}. ${skill} ${step.roll?.total ?? step.total}.`,
        rollWords
      );
    }
    case TableStepKind.SPOTTED: {
      const spotter = step.spotterMemberId
        ? name(step.spotterMemberId)
        : 'Someone';
      return line(`${spotter} saw ${who} turn a die.`);
    }
    case TableStepKind.COMPARED: {
      const scores = step.scores
        .map((s) => `${name(s.memberId)} ${s.score} (${s.source})`)
        .join(', ');
      const beaten =
        step.beatenMemberIds.length > 0
          ? `beaten by ${step.beatenMemberIds.map(name).join(', ')}`
          : 'no seat beat it';
      return line(
        `${who}'s turn (cheat ${step.total}) is compared with the table`,
        [scores ? `scores ${scores}` : '', beaten].filter(Boolean).join(' · ')
      );
    }
    case TableStepKind.WATCH_NEXT:
      return line(`${who} marks a watch for the next ${hand}`);
    case TableStepKind.BARRED:
      return line(`${who} is barred from the table`);
    case TableStepKind.UNBARRED:
      return line(`${who} may sit at the table again`);
    case TableStepKind.FINED:
      return line(
        `${who} is fined ${formatMoney(step.amountCopper)}`,
        `paid to ${step.payee === 'pot' ? `the ${wordFor(words, 'pot', 'one', 'pot')}` : step.payee ? name(step.payee) : 'no one named'}`
      );
    case TableStepKind.CALLED_OFF:
      return line(
        `The ${hand} is called off`,
        `${formatMoney(step.amountCopper)} returned`
      );
    case TableStepKind.CLOSED:
      return line('The table closes');
    case TableStepKind.REOPENED:
      return line('The table reopens');
    default: {
      const said = tableStepLine(step, name);
      if (said) return said;
      const kind = TableStepKind[step.kind] ?? String(step.kind);
      return line(`A table step the studio cannot name yet: ${kind}`);
    }
  }
}

/** Whether a step is about dice, coins, or neither, for the timeline's mark. */
export function tableStepMark(kind: TableStepKind): '⚄' | '¤' | '·' {
  switch (kind) {
    case TableStepKind.ROLLED:
    case TableStepKind.CUPPED:
    case TableStepKind.SHOWN:
    case TableStepKind.KEPT:
    case TableStepKind.WATCHED:
    case TableStepKind.TURNED:
    case TableStepKind.SPOTTED:
    case TableStepKind.COMPARED:
    case TableStepKind.GROUP_RESOLVED:
      return '⚄';
    case TableStepKind.DEALT:
    case TableStepKind.PAID:
    case TableStepKind.VOIDED:
    case TableStepKind.FINED:
    case TableStepKind.CALLED_OFF:
      return '¤';
    default:
      return '·';
  }
}

/** The one short word a timeline cell says a table step did. */
export function tableStepWord(kind: TableStepKind, words?: GameWords): string {
  switch (kind) {
    case TableStepKind.SAT:
      return 'sits';
    case TableStepKind.LEFT:
      return 'leaves';
    case TableStepKind.SAT_OUT:
      return 'sits out';
    case TableStepKind.SAT_IN:
      return 'sits in';
    case TableStepKind.DEALT:
      return 'deals';
    case TableStepKind.TURN:
      return wordFor(words, 'turn', 'one', 'turn');
    case TableStepKind.ROLLED:
      return 'rolls';
    case TableStepKind.KEPT:
      return 'keeps';
    case TableStepKind.FOLDED:
      return 'folds';
    case TableStepKind.OUT:
      return 'is out';
    case TableStepKind.WATCH_NEXT:
      return 'marks a watch';
    case TableStepKind.PAID:
      return 'paid';
    case TableStepKind.SETTLED:
      return 'settled';
    case TableStepKind.VOIDED:
      return 'voided';
    case TableStepKind.BUTTON:
      return wordFor(words, 'button', 'one', 'button');
    case TableStepKind.CUPPED:
      return 'cup';
    case TableStepKind.SHOWN:
      return 'shows';
    case TableStepKind.WATCHED:
      return 'watches';
    case TableStepKind.TURNED:
      return 'turns a die';
    case TableStepKind.SPOTTED:
      return 'spotted';
    case TableStepKind.COMPARED:
      return 'compared';
    case TableStepKind.GROUP_RESOLVED:
      return 'group roll';
    case TableStepKind.BARRED:
      return 'barred';
    case TableStepKind.UNBARRED:
      return 'unbarred';
    case TableStepKind.FINED:
      return 'fined';
    case TableStepKind.CALLED_OFF:
      return 'called off';
    case TableStepKind.CLOSED:
      return 'closes';
    case TableStepKind.REOPENED:
      return 'reopens';
    default:
      return TableStepKind[kind]?.toLowerCase() ?? `step ${kind}`;
  }
}
