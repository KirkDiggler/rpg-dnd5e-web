import { create } from '@bufbuild/protobuf';
import { timestampMs, type Timestamp } from '@bufbuild/protobuf/wkt';
import {
  TableMoveSend,
  TableOffersSchema,
  type GameTable,
  type TableMoveOffer,
  type TableOffers,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { wordFor } from './gameWords';
import type { TableControlState } from './tableState';

/** The offer for one thing to send, or undefined. A value this client does not know is never found. */
function offeredFor(
  offers: TableOffers,
  sends: TableMoveSend
): TableMoveOffer | undefined {
  if (!(sends in TableMoveSend) || sends === TableMoveSend.UNSPECIFIED) {
    return undefined;
  }
  return offers.moves.find((m) => m.sends === sends);
}

/** Whether the server lists a move that sends `sends` (an unknown value is never listed). */
export function isOffered(offers: TableOffers, sends: TableMoveSend): boolean {
  return offeredFor(offers, sends) !== undefined;
}

/**
 * What the controls show, drawn from the viewer's own `offers` and nothing
 * else: a control for each move the server lists, none for a move it does not,
 * and none for a value this client does not know (0, or a number outside its
 * list). The server's list is the whole truth, so no move is worked out here.
 *
 * What is carried state and not a rule stays as it was: the label of the deal
 * after a result, and the note for a seat sitting out.
 */
export function controlsFromOffers(
  table: GameTable,
  member: string,
  selected: readonly number[],
  behind: boolean,
  offers: TableOffers
): TableControlState {
  const hand = table.hand;
  const mine = hand?.seats.find((s) => s.memberId === member);
  const active =
    hand !== undefined && hand.activeMemberId === member && mine !== undefined;
  const viewerSeat = table.seats.find((s) => !s.guard && s.memberId === member);
  const rolled = mine?.rolled.length ?? 0;
  const find = (sends: TableMoveSend) => offeredFor(offers, sends);

  const keepOffer = find(TableMoveSend.KEEP);
  // 0 is no minimum, never "keep none": at least one pick, and the offer's count.
  const keep =
    !!keepOffer && selected.length > 0 && selected.length >= keepOffer.atLeast;

  // Every face-turning offer is a control of its own. An offer with none left
  // is stale, and one with no die or face to choose has nothing to draw.
  const turns = offers.moves
    .filter(
      (m) =>
        m.sends === TableMoveSend.TURN &&
        m.usesLeft !== 0 &&
        m.pieces.length > 0 &&
        m.faces.length > 0
    )
    .map((m) => ({
      skill: m.skill,
      move: m.move,
      usesLeft: m.usesLeft,
      pieces: [...m.pieces],
      faces: [...m.faces],
    }));
  const turn = turns[0] ?? null;

  // A game's own moves: the offer's name is the label and is what is sent.
  const plays = offers.moves
    .filter((m) => m.sends === TableMoveSend.PLAY && m.move !== '')
    .map((m) => m.move);
  const sitIn = find(TableMoveSend.SIT_IN);
  const sitOut = find(TableMoveSend.SIT_OUT);
  return {
    offered: true,
    deal: !!find(TableMoveSend.DEAL),
    dealLabel:
      hand === undefined && table.lastHand && !behind
        ? `Deal the next ${wordFor(table.game?.words, 'hand', 'one', 'hand')}`
        : 'Deal',
    dealNote:
      hand === undefined && viewerSeat?.sittingOut
        ? 'You are sitting out. Another seated player deals, or deal yourself in.'
        : null,
    roll: !!find(TableMoveSend.ROLL),
    watch: !!find(TableMoveSend.WATCH),
    turn,
    ...(turns.length > 0 ? { turns } : {}),
    keep,
    keepAtLeast: keepOffer?.atLeast,
    keepQueue: active && rolled > 0 && !!mine?.underCup && selected.length > 0,
    sitOut: sitIn
      ? { label: 'Deal me in', out: false }
      : sitOut
        ? { label: 'Sit out', out: true }
        : null,
    leave: !!find(TableMoveSend.LEAVE),
    ...(plays.length > 0 ? { plays } : {}),
  };
}

/**
 * What the server last said, in a per-viewer answer (a list or a move), about
 * one table: the viewer's `offers` (absent means the server does not say, and
 * a fallback applies) and `asOf` (the server's time when it built the answer),
 * with when the answer ARRIVED on this client and the order it was sent in.
 *
 * Offers are kept apart from the table itself: a step from the stream carries
 * none (its absence says nothing), so a step never touches this record. The
 * client learns its moves after a step by reading again.
 */
export interface ViewerAnswer {
  offers?: TableOffers;
  asOf?: Timestamp;
  /** The viewer's own seat is marked to watch the next hand. Read from the viewer's own answer only, never a step's table; false also means an older server. */
  watchingNext?: boolean;
  /** The client's own clock reading when the answer arrived. Used only to count a wait from it. */
  arrivedAt: number;
  /** Counts answers as they are recorded, so a view can tell a new one from the last. */
  seq: number;
}

/**
 * How the auto-Show is timed, from what the server last said:
 *
 * - `fallback`: the server does not say (no offers), or it lists a show with a
 *   `not_before` but sent no `as_of`, so no wait may be worked out from it.
 *   The caller times the show as it did before, from the roll's answer.
 * - `none`: offers are present and list no show. Nothing is sent.
 * - `due`: send at `at`, a reading of the CLIENT's own clock. It is the answer's
 *   arrival plus `not_before - as_of`, both server instants, so `not_before` is
 *   never compared with this clock. Delay only lengthens the wait; the server
 *   still judges. A show with no `not_before` is due on arrival.
 */
export type ShowPlan =
  | { kind: 'fallback' }
  | { kind: 'none' }
  | { kind: 'due'; at: number };

export function showPlan(answer: ViewerAnswer | undefined): ShowPlan {
  if (!answer?.offers) return { kind: 'fallback' };
  const show = offeredFor(answer.offers, TableMoveSend.SHOW);
  if (!show) return { kind: 'none' };
  if (!show.notBefore) return { kind: 'due', at: answer.arrivedAt };
  if (!answer.asOf) return { kind: 'fallback' };
  const waitMs = timestampMs(show.notBefore) - timestampMs(answer.asOf);
  return { kind: 'due', at: answer.arrivedAt + Math.max(0, waitMs) };
}

/**
 * The answer to draw from. When the offers could not be read again (past their
 * retries) the last offers are no longer current and are never drawn as if
 * they were: the table is drawn with present-and-empty offers (no move
 * controls, no automatic show) until a read succeeds.
 */
export function staleSafe(
  answer: ViewerAnswer | undefined,
  stale: boolean
): ViewerAnswer | undefined {
  if (!answer || !stale) return answer;
  // Nothing per-viewer is drawn until a read succeeds: no offers, and no mark.
  return {
    ...answer,
    offers: create(TableOffersSchema, { moves: [] }),
    watchingNext: undefined,
  };
}

/**
 * When the nudge is due, from what the server last said:
 *
 * - `none`: the server lists no `play_on` (or lists it with a `not_before` but
 *   sent no `as_of`, so no wait can be worked out from it). Nothing is sent.
 * - `due`: send at `at`, a reading of the CLIENT's own clock: the answer's
 *   arrival plus `not_before - as_of`, both server instants. `key` names the
 *   offer (its `not_before`), so a re-read that lists the same offer is the
 *   same nudge, and a later `not_before` is a new one. A play_on with no
 *   `not_before` is due on arrival.
 */
export type PlayOnPlan =
  | { kind: 'none' }
  | { kind: 'due'; at: number; key: string };

export function playOnPlan(answer: ViewerAnswer | undefined): PlayOnPlan {
  if (!answer?.offers) return { kind: 'none' };
  const nudge = offeredFor(answer.offers, TableMoveSend.PLAY_ON);
  if (!nudge) return { kind: 'none' };
  if (!nudge.notBefore) {
    return { kind: 'due', at: answer.arrivedAt, key: 'now' };
  }
  if (!answer.asOf) return { kind: 'none' };
  const notBefore = timestampMs(nudge.notBefore);
  const waitMs = notBefore - timestampMs(answer.asOf);
  return {
    kind: 'due',
    at: answer.arrivedAt + Math.max(0, waitMs),
    key: String(notBefore),
  };
}
