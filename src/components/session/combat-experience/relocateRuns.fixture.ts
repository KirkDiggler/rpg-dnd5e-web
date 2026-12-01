/**
 * The pieces of one act as production delivers them (rpg-project#1325).
 *
 * A run is the acts of ONE RECORD ENTRY (`actFeed.ts`): every piece of a
 * status is its own entry, so each arrives as its own run — its own id, its
 * own `run_end` — and the pieces share only the ACT TAG. This file turns the
 * table the operator's own run produced (rpg-project#1322, 2026-11-29) into
 * those runs, so no test builds one run holding several pieces again.
 */
import { create, type MessageInitShape } from '@bufbuild/protobuf';
import {
  ActSchema,
  ClockMark,
  Family,
  Loudness,
  PartyKind,
  PartySchema,
  RelocateEnd,
  Sense,
  ShowKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { sameIdRuns } from '../actFeed';

export const VIEWER = 'bard';
export const MARCH = 'The guards march you to the cells.';
export const SET_DOWN_CAUSE = 'dnd5e:consequences:banished';
/** The act tag every piece of the operator's giving carried. */
export const GIVING_TAG = 'speak:01KGIVING9E4Z';

export const memberParty = (id: string) =>
  create(PartySchema, { kind: PartyKind.MEMBER, id });

let counter = 0;
/** One act that is a whole run: a fresh, increasing id, and `run_end`. */
type Body = MessageInitShape<typeof ActSchema>['body'];
function piece(
  body: Body,
  { tag = GIVING_TAG, family = Family.ACT, verb = '' } = {}
): Act {
  counter += 1;
  return create(ActSchema, {
    session: 's',
    id: `id${String(counter).padStart(6, '0')}`,
    act: tag,
    verb,
    family,
    runEnd: true,
    body,
  } as never);
}
type Piece = { tag?: string };

export const speechPiece = (words: string, o: Piece = {}) =>
  piece(
    {
      case: 'speech',
      value: {
        utterance: `u-${words}`,
        speaker: memberParty(VIEWER),
        words,
        loudness: Loudness.SPEAK,
      },
    },
    { ...o, verb: 'speak' }
  );
export const answerPiece = (o: Piece = {}) =>
  piece(
    { case: 'tableAnswer', value: { who: memberParty('warden'), word: 'yes' } },
    { ...o, verb: 'speak', family: Family.TABLE_ANSWER }
  );
export const clockPiece = (o: Piece = {}) =>
  piece(
    { case: 'clock', value: { mark: ClockMark.TURN_ENDED } },
    { ...o, family: Family.CLOCK }
  );
export const perceptionPiece = (o: Piece = {}) =>
  piece(
    {
      case: 'perception',
      value: {
        observer: memberParty(VIEWER),
        sense: Sense.HEARING,
        heard: { kind: 'footsteps', hops: 2 },
      },
    },
    { ...o, family: Family.PERCEPTION }
  );

interface ShowOptions extends Piece {
  who?: string;
}
function showPiece(kind: ShowKind, words: string, o: ShowOptions): Act {
  return piece(
    {
      case: 'show',
      value: {
        member: memberParty(o.who ?? VIEWER),
        show: kind,
        words,
        cause: SET_DOWN_CAUSE,
      },
    },
    { ...o, verb: 'show' }
  );
}
export const fadeOutPiece = (o: ShowOptions = {}) =>
  showPiece(ShowKind.FADE_OUT, '', o);
export const fadeInPiece = (o: ShowOptions = {}) =>
  showPiece(ShowKind.FADE_IN, '', o);
export const wordsPiece = (words: string, o: ShowOptions = {}) =>
  showPiece(ShowKind.WORDS, words, o);

/** A relocation, its own run; `to` and no words unless given. */
export const relocatePiece = (
  o: Piece & {
    who?: string;
    words?: string;
    to?: { x: number; y: number };
  } = {}
) =>
  piece(
    {
      case: 'relocate',
      value: {
        mover: memberParty(o.who ?? VIEWER),
        from: { x: 1, y: 1 },
        to: o.to ?? { x: 9, y: 9 },
        words: o.words ?? '',
        cause: SET_DOWN_CAUSE,
        end: RelocateEnd.BOTH,
      },
    },
    { ...o, verb: 'relocate' }
  );

/**
 * The operator's giving, as the server sent it: thirteen acts, each its own
 * run, in the order of the table in rpg-project#1325. `who` is whose screen
 * the pieces are for.
 */
export function theMarch(o: { who?: string; tag?: string } = {}): Act[] {
  const t: Piece = o.tag === undefined ? {} : { tag: o.tag };
  const s = { ...t, ...(o.who ? { who: o.who } : {}) };
  return [
    speechPiece('Take me to the cells.', t),
    answerPiece(t),
    speechPiece('Guards!', t),
    fadeOutPiece(s),
    wordsPiece(MARCH, s),
    clockPiece(t),
    clockPiece(t),
    clockPiece(t),
    clockPiece(t),
    clockPiece(t),
    relocatePiece(s),
    perceptionPiece(t),
    fadeInPiece(s),
  ];
}

/** The runs the feed hands over for these acts: always one act apiece. */
export function runsOf(acts: readonly Act[]): Act[][] {
  const runs = sameIdRuns(acts);
  if (runs.some((run) => run.length !== 1)) {
    throw new Error('a fixture run holds more than one act');
  }
  return runs;
}
