import {
  controlsFromOffers,
  isOffered,
} from '@/components/session/tables/tableOffers';
import { create } from '@bufbuild/protobuf';
import { TableStepKind } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  TableMoveSend as Send,
  TableOffersSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { guards, recording } from './recording';

export interface Entry {
  id: string;
  faces: number[];
  kept: number[];
  total?: number;
}
export interface Hand {
  index: number;
  phase: 'ready' | 'cupped' | 'shown';
  picks: number[];
  history: Entry[];
}
export const opening: Hand = {
  index: 0,
  phase: 'ready',
  picks: [],
  history: guards.flatMap((g) =>
    g.steps.map((s) => ({
      id: g.id,
      faces: s.faces,
      kept: s.kept,
      total: s.total,
    }))
  ),
};

// A fixture boundary, not a new cup timer. Pause the recorded hand before
// Show so both deliveries can be inspected. Never pass the reply graph on.
export function snapshot(hand: Hand, viewer: string) {
  const mine = viewer === 'ana';
  const cupped = hand.phase === 'cupped';
  const visible = hand.phase === 'shown' || (cupped && mine);
  const { step, answer, reply } = recording(hand.index, visible);
  const table = step.table!;
  const seat = table.hand!.seats.find((s) => s.memberId === 'ana')!;
  if (cupped) {
    seat.underCup = true;
    if (!mine) step.kind = TableStepKind.CUPPED;
  }
  if (hand.phase === 'shown') step.kind = TableStepKind.SHOWN;
  const offers = !mine
    ? create(TableOffersSchema)
    : cupped
      ? create(TableOffersSchema, { moves: [{ sends: Send.SHOW }] })
      : answer.offers!;
  const picks = mine ? hand.picks : [];
  const controls = controlsFromOffers(table, viewer, picks, false, offers);
  const history =
    hand.phase === 'shown'
      ? [...hand.history, { id: 'ana', faces: seat.rolled, kept: seat.kept }]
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
    canShow: isOffered(offers, Send.SHOW),
    canPick: mine && visible && (cupped || isOffered(offers, Send.KEEP)),
  };
}
export function keep(hand: Hand): Hand {
  const state = snapshot(hand, 'ana');
  if (!state.controls.keep) return hand;
  const index = recording(hand.index, true).reply.next?.[
    [...hand.picks].sort((a, b) => a - b).join(',')
  ];
  if (index === undefined)
    throw Error('No recorded response for these positions');
  const { kept, total } = recording(index, false).reply;
  return {
    index,
    phase: 'ready',
    picks: [],
    history: [
      ...hand.history,
      { id: 'ana', faces: state.seat.rolled, kept, total },
    ],
  };
}
