import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';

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

/** Every guard seat's member id, or an empty set when `member` is seated at any table. */
export function sittableGuards(
  tables: readonly GameTable[],
  member: string
): ReadonlySet<string> {
  if (seatedTableOf(tables, member)) return new Set();
  const ids = new Set<string>();
  for (const table of tables) {
    for (const seat of table.seats) {
      if (seat.guard) ids.add(seat.memberId);
    }
  }
  return ids;
}

export interface TableControlState {
  deal: boolean;
  /** Deal reads "Deal the next hand" while a hand's result shows. */
  dealLabel: 'Deal' | 'Deal the next hand';
  /** Why Deal is not offered while the viewer sits out, in the panel's words. */
  dealNote: string | null;
  roll: boolean;
  /** Watch is offered once a hand, to a seat that is dealt in. */
  watch: boolean;
  /** A die of mine under the cup can be turned: the skill the cheat is made with. */
  turn: { skill: string } | null;
  keep: boolean;
  sitOut: { label: 'Sit out' | 'Deal me in'; out: boolean };
  leave: boolean;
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

/** Which moves to offer, read from the table and nothing else. The server decides. */
export function tableControls(
  table: GameTable,
  member: string,
  selected: readonly number[],
  behind = false
): TableControlState {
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
        ? 'Deal the next hand'
        : 'Deal',
    dealNote:
      hand === undefined && viewerSeat?.sittingOut
        ? 'You are sitting out. Another seated player deals, or deal yourself in.'
        : null,
    roll: active && rolled === 0 && !underCup,
    // Only my own seat's flags are read, never another's.
    watch: hand !== undefined && mine !== undefined && !mine.watching,
    turn: turnOffer(table, mine),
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
