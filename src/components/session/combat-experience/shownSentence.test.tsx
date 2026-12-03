/**
 * A SENTENCE SHOWN TO A MEMBER POPS UP FOR THEM (rpg-project#1448, slice
 * rpg-project#1487). The server tells a member alone "You hand over: …" and
 * "You receive: …" as `show` acts with words. They used to reach only the
 * story log; with the log folded the player read nothing. This drives the
 * page's own path: acts -> `buildActStory` (the real toast policy) ->
 * `useStoryNotices` -> `StoryNotices`.
 */
import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  Family,
  Loudness,
  PartyKind,
  PartySchema,
  Sense,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildActStory } from './actStory';
import {
  GIVING_TAG,
  VIEWER,
  fadeInPiece,
  fadeOutPiece,
  memberParty,
  relocatePiece,
  wordsPiece,
} from './relocateRuns.fixture';
import { StoryNotices } from './StoryNotices';
import { useStoryNotices } from './useStoryNotices';

const REPLY = 'Gate guard says to you: “Hand it over, then.”';
const WORDS = 'Hand it over, then.';
const HAND_OVER = 'You hand over: Toy soldier.';
const RECEIVE = 'You receive: Brass key.';
const context = {
  viewerMember: VIEWER,
  memberNames: { [VIEWER]: 'Bard', guard: 'Gate guard' },
};

const guardReply = (): Act =>
  create(ActSchema, {
    session: 's',
    id: 'reply-1',
    act: GIVING_TAG,
    verb: 'speak',
    family: Family.ACT,
    runEnd: true,
    perceived: { senses: [Sense.SIGHT, Sense.HEARING] },
    body: {
      case: 'speech',
      value: {
        utterance: 'u-reply',
        speaker: create(PartySchema, { kind: PartyKind.MEMBER, id: 'guard' }),
        spokenTo: memberParty(VIEWER),
        words: WORDS,
        loudness: Loudness.SPEAK,
      },
    },
  } as never);

const facts = (acts: readonly Act[]) =>
  acts.map((a, index) => ({
    act: a,
    index,
    seq: BigInt(index + 1),
    source: 'live' as const,
    visible: true,
  }));

/** The page's notice surface, fed the way the session feeds it. */
function Page({ acts }: { acts: readonly Act[] }) {
  const story = buildActStory(facts(acts), context);
  const notices = useStoryNotices({
    story,
    scope: 'encounter-a',
    enabled: true,
    streamState: 'live',
  });
  return <StoryNotices entries={notices} />;
}
const noticesNow = () =>
  screen
    .queryAllByRole('article')
    .map((n) => n.querySelector('p')!.textContent);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a member’s page shows what a trade tells them', () => {
  const trade = () => [
    guardReply(),
    wordsPiece(HAND_OVER),
    wordsPiece(RECEIVE),
  ];

  it('the reply, "You hand over" and "You receive" all stand as notices, none dropped', () => {
    const view = render(<Page acts={[]} />);
    act(() => view.rerender(<Page acts={trade()} />));
    const standing = noticesNow();
    // The stack is newest on top: the reverse of the log's order.
    expect(standing).toEqual([RECEIVE, HAND_OVER, REPLY]);
    const tags = screen
      .getAllByRole('article')
      .map((n) => n.querySelector('[data-part="tag"]')!.textContent);
    expect(tags).toEqual(['Shown', 'Shown', 'Speech']);
  });

  it('the log keeps the entries as they were: eyebrow "Shown", the words as headline, in order', () => {
    const rows = buildActStory(facts(trade()), context);
    expect(rows.map((r) => [r.eyebrow, r.headline])).toEqual([
      ['Speech', REPLY],
      ['Shown', HAND_OVER],
      ['Shown', RECEIVE],
    ]);
  });

  it('a fade and a relocation beside the words add no notice of their own', () => {
    const view = render(<Page acts={[]} />);
    act(() =>
      view.rerender(
        <Page acts={[fadeOutPiece(), wordsPiece(HAND_OVER), relocatePiece()]} />
      )
    );
    expect(noticesNow()).toEqual([HAND_OVER]);
  });

  it('words shown to another member pop up for nobody here', () => {
    const view = render(<Page acts={[]} />);
    act(() => view.rerender(<Page acts={[wordsPiece(HAND_OVER)]} />));
    // The list holds what this member is shown first.
    expect(noticesNow()).toEqual([HAND_OVER]);
    act(() =>
      view.rerender(
        <Page
          acts={[wordsPiece(HAND_OVER), wordsPiece(RECEIVE, { who: 'rin' })]}
        />
      )
    );
    expect(noticesNow()).toEqual([HAND_OVER]);
  });
});

describe('what did not pop up still does not', () => {
  it('your own relocation (with its words) stays in the log', () => {
    const rows = buildActStory(
      facts([relocatePiece({ words: 'The cell door shuts.' })]),
      context
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.toastRule).toBeUndefined();
  });

  it('a show of no words has no row and no notice', () => {
    const rows = buildActStory(
      facts([fadeOutPiece(), wordsPiece(HAND_OVER), fadeInPiece()]),
      context
    );
    // The list holds the words first; the fades add nothing to it.
    expect(rows.map((r) => r.headline)).toEqual([HAND_OVER]);
  });
});

describe('a purchase lands on the member’s page (rpg-project#1503)', () => {
  const handed = (by: string, from: string) =>
    create(ActSchema, {
      session: 's',
      id: `hold-${by}`,
      act: GIVING_TAG,
      verb: 'hold',
      family: Family.ACT,
      runEnd: true,
      body: {
        case: 'hold',
        value: {
          by: memberParty(by),
          from: memberParty(from),
          prop: create(PartySchema, { kind: PartyKind.PROP, id: 'brass-key' }),
        },
      },
    } as never);
  const HANDED = 'You get the brass key from Gate guard.';

  it('the reply, the shown sentence and the hand-over all stand, in the stack’s order, none dropped', () => {
    const view = render(<Page acts={[]} />);
    act(() =>
      view.rerender(
        <Page
          acts={[guardReply(), wordsPiece(HAND_OVER), handed(VIEWER, 'guard')]}
        />
      )
    );
    expect(noticesNow()).toEqual([HANDED, HAND_OVER, REPLY]);
  });

  it('a hand-over between two other members pops up for nobody here, beside one that does', () => {
    const view = render(<Page acts={[]} />);
    act(() =>
      view.rerender(
        <Page acts={[wordsPiece(HAND_OVER), handed('rin', 'guard')]} />
      )
    );
    expect(noticesNow()).toEqual([HAND_OVER]);
  });
});
