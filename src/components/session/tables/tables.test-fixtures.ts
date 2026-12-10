import { create } from '@bufbuild/protobuf';
import {
  GameTableSchema,
  TableCheatSchema,
  TableHandResultSchema,
  TableMoveOfferSchema,
  TableMoveSend,
  TableOffersSchema,
  type GameTable,
  type TableHandResult,
  type TableMoveOffer,
  type TableOffers,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';

export const ANA = 'pc-ana';
export const BO = 'guard-bo';
export const DOV = 'guard-dov';
export const NAMES = new Map([
  [ANA, 'Ana'],
  [BO, 'Bo'],
  [DOV, 'Dov'],
]);

const LADYS_FAVOR = {
  id: 'ladys-favor',
  name: "Lady's Favor",
  dice: 5,
  sides: 6,
  keepAtLeast: 1,
  faceScores: [1, 2, 0, 4, 5, 6],
  lowWins: true,
  slots: [],
};
const SEATS = [
  { memberId: BO, guard: true, purseCopper: 300, sittingOut: false },
  { memberId: DOV, guard: true, purseCopper: 250, sittingOut: false },
  { memberId: ANA, guard: false, purseCopper: 0, sittingOut: false },
];

const BASE = {
  id: 'mess-hall-table',
  name: 'The mess hall table',
  game: LADYS_FAVOR,
  stakeCopper: 20,
  seats: SEATS,
  buttonMemberId: DOV,
  carryCopper: 0,
  handsPlayed: 2,
};

/** Between hands, Ana seated, Dov holds the button. */
export const BETWEEN_HANDS: GameTable = create(GameTableSchema, BASE);

/** Ana's turn: she kept a three and four dice are showing. */
export const ANA_ACTIVE: GameTable = create(GameTableSchema, {
  ...BASE,
  hand: {
    potCopper: 60,
    activeMemberId: ANA,
    seats: [
      {
        memberId: DOV,
        kept: [3, 3, 1, 2, 3],
        rolled: [],
        done: true,
        total: 3,
      },
      { memberId: ANA, kept: [3], rolled: [5, 1, 6, 2], done: false, total: 0 },
      { memberId: BO, kept: [], rolled: [], done: false, total: 0 },
    ],
  },
});

/** Bo's turn: Ana is done, Bo kept a one and four dice are showing. */
export const GUARD_ACTIVE: GameTable = create(GameTableSchema, {
  ...BASE,
  hand: {
    potCopper: 60,
    activeMemberId: BO,
    seats: [
      {
        memberId: DOV,
        kept: [3, 3, 1, 2, 3],
        rolled: [],
        done: true,
        total: 3,
      },
      {
        memberId: ANA,
        kept: [3, 1, 1, 2, 3],
        rolled: [],
        done: true,
        total: 4,
      },
      { memberId: BO, kept: [1], rolled: [4, 4, 2, 6], done: false, total: 1 },
    ],
  },
});

const result = (
  init: Parameters<typeof create<typeof TableHandResultSchema>>[1]
) => create(TableHandResultSchema, init);

/** Hand 3 closed: Ana kept five threes (total 0) and takes the 6 sp pot. */
export const RESULT_ANA_WINS: TableHandResult = result({
  handNumber: 3,
  potCopper: 60,
  seats: [
    { memberId: DOV, kept: [1, 2, 4, 5, 6], done: true, total: 18 },
    { memberId: ANA, kept: [3, 3, 3, 3, 3], done: true, total: 0 },
    { memberId: BO, kept: [2, 2, 1, 4, 5], done: true, total: 14 },
  ],
  winnerMemberIds: [ANA],
  paid: [{ memberId: ANA, amountCopper: 60 }],
  carryCopper: 0,
});

/** Hand 2 closed: Bo wins with a total of 3. */
export const RESULT_BO_WINS: TableHandResult = result({
  handNumber: 2,
  potCopper: 60,
  seats: [
    { memberId: DOV, kept: [1, 2, 4, 5, 6], done: true, total: 18 },
    { memberId: BO, kept: [3, 3, 1, 2, 3], done: true, total: 3 },
  ],
  winnerMemberIds: [BO],
  paid: [{ memberId: BO, amountCopper: 60 }],
  carryCopper: 0,
});

/** A tie as the engine splits it: an even split, the odd coin carried (61 copper, 30 each, 1 carried). */
export const RESULT_TIE: TableHandResult = result({
  handNumber: 4,
  potCopper: 61,
  seats: [
    { memberId: DOV, kept: [3, 3, 1, 2, 3], done: true, total: 3 },
    { memberId: ANA, kept: [3, 3, 3, 1, 2], done: true, total: 3 },
    { memberId: BO, kept: [5, 5, 5, 5, 5], done: true, total: 25 },
  ],
  winnerMemberIds: [DOV, ANA],
  paid: [
    { memberId: DOV, amountCopper: 30 },
    { memberId: ANA, amountCopper: 30 },
  ],
  carryCopper: 1,
});

/** Everyone left: no seats, no winners, the pot carries. */
export const RESULT_VOIDED: TableHandResult = result({
  handNumber: 5,
  potCopper: 60,
  seats: [],
  winnerMemberIds: [],
  paid: [],
  carryCopper: 60,
  voided: true,
});

/** Between hands with hand 3's result showing. */
export const BETWEEN_HANDS_WITH_RESULT: GameTable = create(GameTableSchema, {
  ...BASE,
  lastHand: RESULT_ANA_WINS,
});

/** The game with a beat of `seconds`, on any table. */
export function withBeat(table: GameTable, seconds: number): GameTable {
  return create(GameTableSchema, {
    ...table,
    game: { ...table.game!, rollBeatSeconds: seconds },
  });
}

/** `member`'s seat marked under the cup. The server sends `rolled` only to the roller. */
export function underCupOf(
  table: GameTable,
  member: string,
  rolled: number[]
): GameTable {
  return create(GameTableSchema, {
    ...table,
    hand: {
      ...table.hand!,
      activeMemberId: member,
      seats: table.hand!.seats.map((s) =>
        s.memberId === member ? { ...s, underCup: true, rolled } : s
      ),
    },
  });
}

/** Ana rolled under a cup with a 3 s beat; she sees her own faces. */
export const ANA_UNDER_CUP: GameTable = underCupOf(
  withBeat(ANA_ACTIVE, 3),
  ANA,
  [5, 1, 6, 2]
);
/** Bo (a guard) rolled under the cup; Ana is told only that, with no faces. */
export const BO_UNDER_CUP: GameTable = underCupOf(
  withBeat(GUARD_ACTIVE, 3),
  BO,
  []
);

/** A table that allows the cheat of turning a die. */
export function withTurnCheat(table: GameTable): GameTable {
  return create(GameTableSchema, {
    ...table,
    cheats: [
      create(TableCheatSchema, {
        name: 'Palm',
        kind: 'turn',
        skill: 'dnd5e:skill:sleight-of-hand',
      }),
    ],
  });
}

/** `member`'s seat in the open hand, with the flags the server sets on the viewer's own seat. */
export function withSeatFlags(
  table: GameTable,
  member: string,
  flags: { watching?: boolean; turned?: boolean; turnsLeft?: number }
): GameTable {
  return create(GameTableSchema, {
    ...table,
    hand: {
      ...table.hand!,
      seats: table.hand!.seats.map((s) =>
        s.memberId === member ? { ...s, ...flags } : s
      ),
    },
  });
}

/** One move the server offers, as `sends` names it. */
export function offer(
  sends: TableMoveSend | number,
  init: Partial<Omit<TableMoveOffer, '$typeName' | '$unknown' | 'sends'>> = {}
): TableMoveOffer {
  return create(TableMoveOfferSchema, {
    move: TableMoveSend[sends] ?? 'unknown',
    ...init,
    sends: sends as TableMoveSend,
  });
}

/** The viewer's offers, PRESENT: the whole list (none is present and empty). */
export function offers(...moves: TableMoveOffer[]): TableOffers {
  return create(TableOffersSchema, { moves });
}

/**
 * A table save's working as it came over the wire from the game server's own
 * acceptance run (a contest hand, the saver at disadvantage from a status the
 * game gave): two d20 rolled and the first kept, one modifier by its source,
 * and the status that imposed the disadvantage.
 */
export const REAL_SAVE_WORKING_ROLL_JSON = {
  expression: '1d20+2',
  dice: [15],
  modifiers: [
    { source: 'Constitution', value: 2, sourceRef: 'dnd5e:abilities:con' },
  ],
  total: 17,
  influences: [
    {
      kind: 'INFLUENCE_KIND_DISADVANTAGE',
      sourceRef: 'dnd5e:conditions:linked-effects',
      sourceId: 'mess-hall-table',
      name: 'Tipsy (placeholder)',
      sourceLabel: 'condition',
    },
  ],
  terms: [
    {
      count: 1,
      dieSize: 20,
      faces: [15],
      sourceRef: 'dnd5e:abilities:con',
      sourceName: 'Constitution',
      sourceId: 'alice',
      rolled: [15, 15],
      keptIndices: [0],
    },
  ],
};
