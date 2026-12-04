/**
 * A table game's record as the server's own acceptance test for the record
 * (rpg-api `TestAcceptance_TheRecordCarriesEachTableStepsAudienceAndTypedStep`)
 * writes it: bob watches (and scores 21), alice rolls five sixes under the
 * cup, turns die 1 from a 6 to a 1 (cheat total 12), bob beats the cheat and
 * is told, the compare is in the record only, and alice shows. Each
 * `table_step` row carries its audience and the typed step; the compare is
 * left untyped, as that server leaves it today. The rows are hand-built in
 * the record's wire shape.
 */
import type { RecordRow } from '@/components/session/recordFeed';
import { create } from '@bufbuild/protobuf';
import {
  RollSchema,
  TableSeatScoreSchema,
  TableStepActSchema,
  TableStepKind,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';

export const ALICE = 'alice';
export const BOB = 'bob';
export const GUARD = 'guard-1';
export const TABLE = 'mess-hall-table';
export const NAMES = new Map([
  [ALICE, 'Alice'],
  [BOB, 'Bob'],
  [GUARD, 'Guard'],
]);
export const SEATS = [ALICE, BOB, GUARD];

const GAME = {
  id: 'ladys-favor',
  name: "Lady's Favor",
  dice: 5,
  sides: 6,
  keepAtLeast: 1,
  faceScores: [1, 2, 0, 4, 5, 6],
  lowWins: true,
  slots: [],
};

interface SeatView {
  memberId: string;
  kept?: number[];
  rolled?: number[];
  underCup?: boolean;
  done?: boolean;
  total?: number;
}

/** The table at the moment of a step, as that step's audience saw it. */
export function tableAt(seats: SeatView[], active = ALICE): GameTable {
  return create(GameTableSchema, {
    id: TABLE,
    name: 'The mess hall table',
    game: GAME,
    stakeCopper: 20,
    seats: [
      { memberId: ALICE, guard: false, purseCopper: 0, sittingOut: false },
      { memberId: BOB, guard: false, purseCopper: 0, sittingOut: false },
      { memberId: GUARD, guard: true, purseCopper: 300, sittingOut: false },
    ],
    buttonMemberId: GUARD,
    carryCopper: 0,
    handsPlayed: 0,
    cheats: [
      { name: 'Palm', kind: 'turn', skill: 'dnd5e:skill:sleight-of-hand' },
    ],
    hand: {
      potCopper: 60,
      activeMemberId: active,
      seats: seats.map((s) => ({
        kept: [],
        rolled: [],
        underCup: false,
        done: false,
        total: 0,
        ...s,
      })),
    },
  });
}

const SIXES = [6, 6, 6, 6, 6];
const cupDown = (): SeatView[] => [
  { memberId: ALICE, underCup: true },
  { memberId: BOB },
  { memberId: GUARD },
];
const cupUpForAlice = (rolled: number[]): SeatView[] => [
  { memberId: ALICE, underCup: true, rolled },
  { memberId: BOB },
  { memberId: GUARD },
];

function step(init: Parameters<typeof create<typeof TableStepActSchema>>[1]) {
  return create(TableStepActSchema, { tableId: TABLE, ...init });
}

const roll = (total: number, dice: number[]) =>
  create(RollSchema, { expression: '1d20+1', dice, total });

/** One `table_step` row: the beat's own raw fields, its audience, its typed step. */
export function tableRow(
  id: string,
  act: string,
  actor: string,
  kind: string,
  audience: readonly string[] | undefined,
  typed: TableStepAct | undefined
): RecordRow {
  return {
    id,
    at: 1n,
    act,
    beat: 'table_step',
    fields: {
      beat: 'table_step',
      actor,
      table: TABLE,
      step: kind,
      data: { kind },
    },
    ...(audience === undefined ? {} : { audience }),
    ...(typed ? { tableStep: typed } : {}),
  };
}

const joined = (id: string, member: string): RecordRow => ({
  id,
  at: 0n,
  act: '',
  beat: 'joined',
  fields: { beat: 'joined', member, kind: 'player' },
});

export const STEPS = {
  watched: step({
    kind: TableStepKind.WATCHED,
    seatMemberId: BOB,
    roll: roll(21, [20]),
    total: 21,
    table: tableAt(
      [{ memberId: ALICE }, { memberId: BOB }, { memberId: GUARD }],
      BOB
    ),
  }),
  rolled: step({
    kind: TableStepKind.ROLLED,
    seatMemberId: ALICE,
    faces: SIXES,
    table: tableAt(cupUpForAlice(SIXES)),
  }),
  cupped: step({
    kind: TableStepKind.CUPPED,
    seatMemberId: ALICE,
    table: tableAt(cupDown()),
  }),
  turned: step({
    kind: TableStepKind.TURNED,
    seatMemberId: ALICE,
    fromFace: 6,
    toFace: 1,
    die: 1,
    roll: roll(12, [11]),
    table: tableAt(cupUpForAlice([1, 6, 6, 6, 6])),
  }),
  compared: step({
    kind: TableStepKind.COMPARED,
    seatMemberId: ALICE,
    total: 12,
    scores: [
      create(TableSeatScoreSchema, {
        memberId: BOB,
        score: 21,
        source: 'watch',
      }),
      create(TableSeatScoreSchema, {
        memberId: GUARD,
        score: 11,
        source: 'passive',
      }),
    ],
    beatenMemberIds: [BOB],
    table: tableAt(cupUpForAlice([1, 6, 6, 6, 6])),
  }),
  spotted: step({
    kind: TableStepKind.SPOTTED,
    seatMemberId: ALICE,
    spotterMemberId: BOB,
    shareable: true,
    table: tableAt(cupDown()),
  }),
  shown: step({
    kind: TableStepKind.SHOWN,
    seatMemberId: ALICE,
    faces: [1, 6, 6, 6, 6],
    table: tableAt([
      { memberId: ALICE, rolled: [1, 6, 6, 6, 6] },
      { memberId: BOB },
      { memberId: GUARD },
    ]),
  }),
};

/** The run: rows 0-1 join the party; then four table moves, each one act. */
export function tableRunRows(
  options: { compared?: 'typed' | 'untyped'; typed?: boolean } = {}
): RecordRow[] {
  const typed = options.typed ?? true;
  const t = (s: TableStepAct) => (typed ? s : undefined);
  const compared = options.compared ?? 'untyped';
  return [
    joined('0001', ALICE),
    joined('0002', BOB),
    tableRow(
      '0003',
      'table_move:1',
      BOB,
      'watched',
      typed ? [BOB] : undefined,
      t(STEPS.watched)
    ),
    tableRow(
      '0004',
      'table_move:2',
      ALICE,
      'rolled',
      typed ? [ALICE] : undefined,
      t(STEPS.rolled)
    ),
    tableRow(
      '0005',
      'table_move:2',
      ALICE,
      'cupped',
      typed ? [BOB, GUARD] : undefined,
      t(STEPS.cupped)
    ),
    tableRow(
      '0006',
      'table_move:3',
      ALICE,
      'turned',
      typed ? [ALICE] : undefined,
      t(STEPS.turned)
    ),
    tableRow(
      '0007',
      'table_move:3',
      ALICE,
      'compared',
      typed ? [] : undefined,
      typed && compared === 'typed' ? STEPS.compared : undefined
    ),
    tableRow(
      '0008',
      'table_move:3',
      BOB,
      'spotted',
      typed ? [BOB] : undefined,
      t(STEPS.spotted)
    ),
    tableRow(
      '0009',
      'table_move:4',
      ALICE,
      'shown',
      typed ? SEATS : undefined,
      t(STEPS.shown)
    ),
  ];
}
