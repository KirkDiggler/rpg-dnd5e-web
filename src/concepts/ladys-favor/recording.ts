import type { ViewerAnswer } from '@/components/session/tables/tableOffers';
import { create } from '@bufbuild/protobuf';
import {
  PartyKind,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  TableMoveSend,
  TableOffersSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import capture from './tableplay.json';

// Recorded off-line with tableplay at rulebooks/dnd5e/v0.325.0. Each edge
// is a reply to an exact set of zero-based picks, not a browser scoring rule.
export interface Reply {
  kept: number[];
  total: number;
  roll?: number[];
  next?: Partial<Record<string, number>>;
  done?: boolean;
  paid?: string[];
}
const replies: readonly Reply[] = capture.nodes;
export const names: Record<string, string> = {
  ana: 'You',
  'guard-a': 'Bo',
  'guard-b': 'Dov',
};
export const guards = ['guard-a', 'guard-b'].map((id) => ({
  id,
  steps: capture.guardSteps.filter((step) => step.seat === id),
}));
const game = {
  id: 'ladys-favor',
  name: 'Lady’s Favor',
  dice: 5,
  sides: 6,
  keepAtLeast: 1,
  lowWins: true,
  faceScores: [1, 2, 0, 4, 5, 6],
};
export function recording(
  index: number,
  showing: boolean,
  watch?: { seat: string; turn: number },
  picked: number[] = [],
  reply: Reply = replies[index]
) {
  const seat = watch?.seat ?? 'ana';
  const turns = guards.find((guard) => guard.id === seat)?.steps;
  const turn = watch ? turns?.[watch.turn] : undefined;
  const prior = watch ? turns?.[watch.turn - 1] : reply;
  const rolled = turn?.faces ?? (showing ? reply.roll : undefined) ?? [];
  const table = create(GameTableSchema, {
    id: 'mess-hall-table',
    name: 'Mess hall',
    game,
    stakeCopper: 20,
    seats: [
      { memberId: 'ana' },
      ...guards.map((g) => ({ memberId: g.id, guard: true })),
    ],
    hand: {
      activeMemberId: seat,
      potCopper: 60,
      seats: [
        {
          memberId: 'ana',
          kept: reply.kept,
          rolled: watch ? [] : rolled,
          total: reply.total,
          done: reply.done,
        },
        ...guards.map((g) => {
          const now = g.id === seat;
          const visible = now ? prior : g.steps.at(-1);
          return {
            memberId: g.id,
            kept: visible?.kept,
            rolled: now ? rolled : [],
            total: visible?.total,
            done: !now,
          };
        }),
      ],
    },
  });
  const kind = turn
    ? TableStepKind.SHOWN
    : showing
      ? TableStepKind.ROLLED
      : index === 0
        ? TableStepKind.DEALT
        : TableStepKind.KEPT;
  const step = create(TableStepActSchema, {
    tableId: table.id,
    table,
    by: { kind: PartyKind.MEMBER, id: seat },
    seatMemberId: seat,
    kind,
    faces: kind === TableStepKind.KEPT ? picked : rolled,
    ...(kind === TableStepKind.KEPT
      ? { total: reply.total, kept: reply.kept, done: reply.done }
      : {}),
  });
  // Fixture for a separate viewer answer after the roll has been shown. The
  // dice step itself never authorizes a move. A guard replay is read-only.
  const answer: ViewerAnswer = {
    seq: index * 2 + Number(showing),
    arrivedAt: 0,
    offers: create(TableOffersSchema, {
      moves:
        watch || reply.done
          ? []
          : showing
            ? [{ sends: TableMoveSend.KEEP, atLeast: 1 }]
            : [{ sends: TableMoveSend.ROLL }],
    }),
  };
  return { step, answer, reply, turn };
}
