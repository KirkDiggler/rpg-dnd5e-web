import {
  TableMoveSend,
  type GameTable,
  type TableOffers,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { wordFor } from './gameWords';
import { controlsFromOffers, isOffered } from './tableOffers';

/** The table with `table.id` replaced in place, or appended when unknown. Never mutates. */
export function replaceTable(
  tables: readonly GameTable[],
  table: GameTable
): GameTable[] {
  const at = tables.findIndex((t) => t.id === table.id);
  if (at < 0) return [...tables, table];
  const next = [...tables];
  next[at] = table;
  return next;
}

/** The table where `member` holds a player (non-guard) seat. */
export function seatedTableOf(
  tables: readonly GameTable[],
  member: string
): GameTable | undefined {
  if (!member) return undefined;
  return tables.find((t) =>
    t.seats.some((s) => !s.guard && s.memberId === member)
  );
}

/** The table where `subject` holds a guard seat. */
export function tableOfGuard(
  tables: readonly GameTable[],
  subject: string
): GameTable | undefined {
  return tables.find((t) =>
    t.seats.some((s) => s.guard && s.memberId === subject)
  );
}

/**
 * Every guard seat's member id, or an empty set when `member` is seated at any
 * table. `offersOf` gives the viewer's offers for a table (absent when the
 * server sent none): a table whose offers do not list the sit is not sittable,
 * a table with no offers is as it was.
 */
export function sittableGuards(
  tables: readonly GameTable[],
  member: string,
  offersOf?: (tableId: string) => TableOffers | undefined
): ReadonlySet<string> {
  if (seatedTableOf(tables, member)) return new Set();
  const ids = new Set<string>();
  for (const table of tables) {
    const offers = offersOf?.(table.id);
    if (offers && !isOffered(offers, TableMoveSend.SIT)) continue;
    for (const seat of table.seats) {
      if (seat.guard) ids.add(seat.memberId);
    }
  }
  return ids;
}

/** One face-turning offer: its own name, uses left, dice and faces. */
export interface TurnOfferView {
  skill: string;
  move?: string;
  usesLeft?: number;
  pieces?: readonly number[];
  faces?: readonly number[];
}

export interface TableControlState {
  deal: boolean;
  /** Deal reads "Deal the next hand" while a hand's result shows. */
  dealLabel: string;
  /** Why Deal is not offered while the viewer sits out, in the panel's words. */
  dealNote: string | null;
  roll: boolean;
  /** Watch is offered once a hand, to a seat that is dealt in. */
  watch: boolean;
  /**
   * A die of mine under the cup can be turned: the skill the cheat is made
   * with. Set from the server's offers, the rest: `move` is the cheat's own
   * name, `usesLeft` how many are left (absent: no limit), `pieces` the dice
   * under my cup that may be turned (from 0) and `faces` the positions (from 1)
   * they may be turned to. Absent on the fallback: any die, any face.
   */
  turn: TurnOfferView | null;
  /**
   * Every face-turning offer that can be drawn, in the offers' order (the
   * first is `turn`): one control each. With no offers, the one fallback turn.
   */
  turns?: readonly TurnOfferView[];
  keep: boolean;
  /** Null when the server lists neither sit out nor sit in (offers only). */
  sitOut: { label: 'Sit out' | 'Deal me in'; out: boolean } | null;
  leave: boolean;
  /** Offers only: each move the game itself offers, by its own name, in the offers' order. */
  plays?: readonly string[];
  /** Set only when the server's offers drew these controls (the whole truth). */
  offered?: true;
  /**
   * Offers only: a keep may be armed now (my roll is under the cup and a die is
   * picked). It is input sequencing; the keep is sent only once the server
   * offers it, and the fewest dice then is the offer's `keepAtLeast`.
   */
  keepQueue?: boolean;
  /** Offers only: the fewest dice the server will take on a keep, 0 for no minimum. */
  keepAtLeast?: number;
}

/**
 * A turn is offered under my own cup while the table allows one and I may
 * still turn: with no limit written (`turnsLeft` absent) always, with one
 * while `turnsLeft` is above 0. Having turned once does not hide it.
 */
function turnOffer(
  table: GameTable,
  mine: GameTable['hand'] extends infer H
    ? H extends { seats: Array<infer S> }
      ? S | undefined
      : undefined
    : undefined
): { skill: string } | null {
  if (!mine?.underCup || mine.rolled.length === 0) return null;
  if (mine.turnsLeft !== undefined && mine.turnsLeft <= 0) return null;
  const cheat = table.cheats.find((c) => c.kind === 'turn');
  return cheat ? { skill: cheat.skill } : null;
}

/**
 * Which moves to offer. When the server sent the viewer's `offers` (present,
 * even empty) they are the whole truth and `controlsFromOffers` draws them.
 * With none (`offers` absent: a server that does not say) this is the
 * fallback, the one place the table alone is read for the moves, as before.
 */
export function tableControls(
  table: GameTable,
  member: string,
  selected: readonly number[],
  behind = false,
  offers?: TableOffers
): TableControlState {
  if (offers)
    return controlsFromOffers(table, member, selected, behind, offers);
  const hand = table.hand;
  const mine = hand?.seats.find((s) => s.memberId === member);
  const active =
    hand !== undefined && hand.activeMemberId === member && mine !== undefined;
  const viewerSeat = table.seats.find((s) => !s.guard && s.memberId === member);
  const rolled = mine?.rolled.length ?? 0;
  // A roll under the cup is shown by the client on its own; Roll waits.
  const underCup = mine?.underCup ?? false;
  return {
    deal: hand === undefined && !viewerSeat?.sittingOut,
    dealLabel:
      hand === undefined && table.lastHand && !behind
        ? `Deal the next ${wordFor(table.game?.words, 'hand', 'one', 'hand')}`
        : 'Deal',
    dealNote:
      hand === undefined && viewerSeat?.sittingOut
        ? 'You are sitting out. Another seated player deals, or deal yourself in.'
        : null,
    roll: active && rolled === 0 && !underCup,
    // Only my own seat's flags are read, never another's.
    watch: hand !== undefined && mine !== undefined && !mine.watching,
    ...(() => {
      const turn = turnOffer(table, mine);
      return turn ? { turn, turns: [turn] } : { turn };
    })(),
    // Dice are chosen under my own cup too (Keep then lifts the cup first).
    keep:
      active &&
      rolled > 0 &&
      selected.length > 0 &&
      (selected.length >= (table.game?.keepAtLeast ?? 0) ||
        selected.length === rolled),
    sitOut: viewerSeat?.sittingOut
      ? { label: 'Deal me in', out: false }
      : { label: 'Sit out', out: true },
    leave: true,
  };
}
