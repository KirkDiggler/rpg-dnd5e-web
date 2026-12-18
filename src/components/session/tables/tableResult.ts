import { formatMoney } from '@/utils/money';
import type { TableHandResult } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { wordFor, type GameWords } from './gameWords';

export interface ResultWords {
  headline: string;
  detail: string;
  /** The winners' member ids, for the Winner badge. */
  winners: ReadonlySet<string>;
}

const UNREADABLE = 'Part of this result could not be read';

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * A hand that ended with no settle: not voided, no winner, no payment and a
 * pot of 0 (a game with no pot). It is simply over; nothing in it is unread.
 */
export function endedWithNoPot(result: TableHandResult): boolean {
  return (
    !result.voided &&
    result.winnerMemberIds.length === 0 &&
    result.paid.length === 0 &&
    result.potCopper === 0
  );
}

/**
 * The words for one hand's result. Every number is the server's: a winner's
 * total is read off that seat, each share off `paid`, the carry off
 * `carryCopper`. Nothing is compared, summed or divided here. What cannot be
 * read (a winner with no seat or no payment) is left out of the sentence and
 * the detail says so; nothing is filled in.
 */
export function resultWords(
  result: TableHandResult,
  viewer: string,
  name: (memberId: string) => string,
  options: { dice: boolean; words?: GameWords }
): ResultWords {
  const winners = new Set(result.winnerMemberIds);
  const hand = wordFor(options.words, 'hand', 'one', 'hand');
  const pot = wordFor(options.words, 'pot', 'one', 'pot');
  const carry =
    result.carryCopper > 0
      ? `${formatMoney(result.carryCopper)} carries to the next ${hand}`
      : '';
  if (result.voided) {
    return { headline: `No one took the ${pot}`, detail: carry, winners };
  }
  if (endedWithNoPot(result)) {
    return { headline: `The ${hand} is over`, detail: '', winners };
  }
  if (result.winnerMemberIds.length === 0) {
    return {
      headline: `The ${hand} is over`,
      detail: UNREADABLE,
      winners,
    };
  }
  const who = (id: string) => (id === viewer ? 'You' : name(id));
  const seatOf = (id: string) => result.seats.find((s) => s.memberId === id);
  const paidTo = (id: string) => result.paid.find((p) => p.memberId === id);

  const first = result.winnerMemberIds[0]!;
  const seat = seatOf(first);
  const payment = paidTo(first);
  const unreadable = result.winnerMemberIds.some(
    (id) => !seatOf(id) || !paidTo(id)
  );
  const withTotal =
    options.dice && seat ? ` with a total of ${seat.total}` : '';
  const details = [carry, unreadable ? UNREADABLE : ''].filter(Boolean);

  if (result.winnerMemberIds.length === 1) {
    const verb = first === viewer ? 'win' : 'wins';
    const amount = payment ? ` ${formatMoney(payment.amountCopper)}` : '';
    return {
      headline: `${who(first)} ${verb}${amount}${withTotal}`,
      detail: details.join(' · '),
      winners,
    };
  }
  // "each" reads the first payment: the engine splits a tie evenly and carries
  // the odd coin, so every winner was paid the same.
  const each = payment ? `, ${formatMoney(payment.amountCopper)} each` : '';
  return {
    headline: `${joinNames(result.winnerMemberIds.map(who))} split the ${pot}${each}${withTotal ? `,${withTotal}` : ''}`,
    detail: details.join(' · '),
    winners,
  };
}
