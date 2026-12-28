import {
  controlsFromOffers,
  isOffered,
  showPlan,
} from '@/components/session/tables/tableOffers';
import { create } from '@bufbuild/protobuf';
import { timestampFromMs } from '@bufbuild/protobuf/wkt';
import { TableStepKind } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  TableMoveSend as Send,
  TableOffersSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import palmCapture from './palm.json?raw';
import { guards, recording, type Reply } from './recording';

// tableplay v0.325.0, same scripted rolls as tableplay.json with one Palm
// per hand. Keys are original reply : position : requested face. Responses
// include every subsequent Keep and payment, not browser-adjusted scores.
const palm: {
  base: number;
  nodes: Reply[];
  turns: Partial<Record<string, number>>;
} = JSON.parse(palmCapture);
function recorded(index: number, visible: boolean) {
  return recording(
    index,
    visible,
    undefined,
    [],
    palm.nodes[index - palm.base]
  );
}
// Captured at guard.go's moveKeep boundary. Equal faces cannot identify picks.
const guardPicks: Record<string, number[][]> = {
  'guard-a': [[0, 1], [0], [0], [0]],
  'guard-b': [[0], [0, 1], [1], [0]],
};
export interface Entry {
  id: string;
  faces: number[];
  prior: number[];
  selected: number[];
  kept: number[];
  total?: number;
}
export interface Hand {
  index: number;
  phase: 'ready' | 'cupped' | 'shown';
  picks: number[];
  history: Entry[];
  usedPalm?: boolean;
  rolledAt?: number;
  beat?: number;
}
export const opening: Hand = {
  index: 0,
  phase: 'ready',
  picks: [],
  history: guards.flatMap((g) =>
    g.steps.map((s, i) => ({
      id: g.id,
      faces: s.faces,
      prior: g.steps[i - 1]?.kept ?? [],
      selected: guardPicks[g.id][i],
      kept: s.kept,
      total: s.total,
    }))
  ),
};

// Both seats share a fixture clock, not authority. A witness can advance
// the bench after the beat, but never receives a SHOW or TURN offer.
export function snapshot(hand: Hand, viewer: string) {
  const mine = viewer === 'ana';
  const cupped = hand.phase === 'cupped';
  const visible = hand.phase === 'shown' || (cupped && mine);
  const { step, answer, reply } = recorded(hand.index, visible);
  const table = step.table!;
  const seat = table.hand!.seats.find((s) => s.memberId === 'ana')!;
  if (cupped) {
    seat.underCup = true;
    if (!mine) step.kind = TableStepKind.CUPPED;
  }
  if (hand.phase === 'shown') step.kind = TableStepKind.SHOWN;
  if (step.kind === TableStepKind.KEPT) {
    const last = hand.history.at(-1);
    if (last?.id === 'ana')
      step.faces = last.selected.map((i) => last.faces[i]);
  }
  const arrivedAt = hand.rolledAt ?? 0;
  const beat = hand.beat ?? 0;
  const cupOffers = create(TableOffersSchema, {
    moves: [
      { sends: Send.SHOW, notBefore: timestampFromMs(arrivedAt + beat) },
      ...(!hand.usedPalm && cupped && mine
        ? [
            {
              sends: Send.TURN,
              move: 'Palm',
              skill: 'sleight-of-hand',
              usesLeft: 1,
              pieces: seat.rolled.map((_, i) => i),
              faces: [1, 2, 3, 4, 5, 6],
            },
          ]
        : []),
    ],
  });
  const plan = showPlan({
    offers: cupOffers,
    asOf: timestampFromMs(arrivedAt),
    arrivedAt,
    seq: answer.seq,
  });
  const offers = !mine
    ? create(TableOffersSchema)
    : cupped
      ? cupOffers
      : answer.offers!;
  const picks = mine && hand.phase === 'shown' ? hand.picks : [];
  const controls = controlsFromOffers(table, viewer, picks, false, offers);
  const history =
    hand.phase === 'shown'
      ? [
          ...hand.history,
          {
            id: 'ana',
            faces: seat.rolled,
            prior: seat.kept,
            selected: [],
            kept: seat.kept,
          },
        ]
      : hand.history;
  return {
    step,
    table,
    seat,
    viewer,
    offers,
    picks,
    history,
    paid: reply.paid,
    controls,
    beat,
    readyAt: plan.kind === 'due' ? plan.at : arrivedAt,
    canShow: isOffered(offers, Send.SHOW),
    canPick: mine && hand.phase === 'shown' && isOffered(offers, Send.KEEP),
  };
}
export function turn(hand: Hand, index: number, face: number): Hand {
  const offer = snapshot(hand, 'ana').controls.turn;
  if (!offer?.pieces?.includes(index) || !offer.faces?.includes(face))
    return hand;
  const next = palm.turns[`${hand.index}:${index}:${face}`];
  return next === undefined ? hand : { ...hand, index: next, usedPalm: true };
}
export function keep(hand: Hand): Hand {
  const state = snapshot(hand, 'ana');
  if (!state.controls.keep) return hand;
  const index = recorded(hand.index, true).reply.next?.[
    [...hand.picks].sort((a, b) => a - b).join(',')
  ];
  if (index === undefined)
    throw Error('No recorded response for these positions');
  const { kept, total } = recorded(index, false).reply;
  return {
    index,
    usedPalm: hand.usedPalm,
    phase: 'ready',
    picks: [],
    history: [
      ...hand.history,
      {
        id: 'ana',
        prior: state.seat.kept,
        selected: hand.picks,
        faces: state.seat.rolled,
        kept,
        total,
      },
    ],
  };
}
