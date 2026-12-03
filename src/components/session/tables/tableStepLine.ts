import { formatMoney } from '@/utils/money';
import {
  TableStepKind,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';

export interface TableStepLine {
  eyebrow: string;
  headline: string;
  detail: string;
  tone: 'neutral' | 'success' | 'turn';
}

/**
 * The words for one table step. Every number is the server's: faces,
 * total and amount print as sent.
 */
export function tableStepLine(
  step: TableStepAct,
  name: (memberId: string) => string
): TableStepLine | null {
  const who = name(step.seatMemberId || step.by?.id || '');
  const faces = step.faces.join(', ');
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
    case TableStepKind.KEPT:
      return line(
        `${who} keeps ${faces}`,
        step.done ? `Final total ${step.total}` : `Total so far ${step.total}`
      );
    case TableStepKind.FOLDED:
      return line(`${who} folds`);
    case TableStepKind.PAID:
      return line(`${who} wins ${coins}`, '', 'success');
    case TableStepKind.SETTLED:
      return line('The hand is over');
    case TableStepKind.VOIDED:
      return line('No one takes the pot', `${coins} carries to the next hand`);
    case TableStepKind.BUTTON:
      return line(`The button passes to ${who}`);
    default:
      return null;
  }
}
