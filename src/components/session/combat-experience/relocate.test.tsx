/**
 * The cut and the arrest (rpg-project#925), from fixtures shaped as the wire
 * sends them (rpg-api-protos v0.1.276): a `RelocateAct` per recipient, with
 * only the end that recipient perceived, and an `ArrestAct` naming who was
 * taken as they perceived it.
 */
import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  Family,
  PartyKind,
  PartySchema,
  PerceivedSchema,
  RelocateEnd,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cubeToWorld } from '../../hex-grid/hexMath';
import { driftAt, driftToward } from '../../hex-grid/presentationDrift';
import { refreshKeysForAct } from '../actRefreshKeys';
import { buildActStory } from './actStory';
import { describeAct } from './describeAct';
import {
  CUT_HOLD_MS,
  CUT_IN_MS,
  CUT_MAX_MS,
  CUT_OUT_MS,
  cutMaxMs,
  ownRelocation,
  useRelocateCut,
  walkOffFor,
  type RelocateCut,
} from './relocateCut';
import { RelocateCutOverlay } from './RelocateCutOverlay';
import {
  MARCH,
  fadeInPiece,
  fadeOutPiece,
  relocatePiece,
  runsOf,
  theMarch,
  wordsPiece,
} from './relocateRuns.fixture';
import { toastFor } from './toastPolicy';

const viewer = 'bard';
const names = { bard: 'Bard', barbarian: 'Barbarian', bea: 'Bea' };
const context = { viewerMember: viewer, memberNames: names };
const member = (id: string) =>
  create(PartySchema, { kind: PartyKind.MEMBER, id });
const ARREST = 'dnd5e:consequences:arrest';
const WORDS = 'You are taken to the cells.';

function relocate(
  value: Record<string, unknown>,
  { via = [] as string[], id = 'r1' } = {}
): Act {
  return create(ActSchema, {
    session: 's',
    id,
    act: 'speak:1',
    verb: 'speak',
    family: Family.ACT,
    perceived: via.length
      ? create(PerceivedSchema, { via: via.map(member) })
      : undefined,
    body: { case: 'relocate', value: { cause: ARREST, ...value } },
  } as never);
}

function arrest(taken: string[]): Act {
  return create(ActSchema, {
    session: 's',
    id: 'a1',
    family: Family.STATE,
    body: {
      case: 'arrest',
      value: {
        interaction: 'front-gate',
        taken: taken.map(member),
        cell: 'cells',
      },
    },
  } as never);
}

const row = (a: Act) =>
  buildActStory(
    [{ act: a, index: 0, seq: 1n, source: 'live', visible: true }],
    context
  )[0]!;

/** Everything a row says, in any of its parts. */
const said = (a: Act) => {
  const r = row(a);
  return `${r.eyebrow} ${r.headline} ${r.detail} ${r.toastText ?? ''}`;
};

describe('the log line, by end', () => {
  it('the viewer’s own reads the authored words, mover-keyed, never words-keyed', () => {
    const own = relocate({
      mover: member(viewer),
      from: { x: 1, y: 1 },
      to: { x: 9, y: 9 },
      words: WORDS,
      end: RelocateEnd.BOTH,
    });
    expect(row(own).headline).toBe(WORDS);
    expect(
      row(
        relocate({
          mover: member(viewer),
          to: { x: 9, y: 9 },
          end: RelocateEnd.BOTH,
        })
      ).headline
    ).toBe('You are led away.');
  });

  it('BOTH, LEFT and ARRIVED word the cause for someone else', () => {
    expect(
      row(
        relocate({
          mover: member('barbarian'),
          from: { x: 1, y: 1 },
          to: { x: 9, y: 9 },
          end: RelocateEnd.BOTH,
        })
      ).headline
    ).toBe('Barbarian is led away under arrest.');
    expect(
      row(
        relocate({
          mover: member('barbarian'),
          from: { x: 1, y: 1 },
          end: RelocateEnd.LEFT,
        })
      ).headline
    ).toBe('Barbarian is led away under arrest.');
    expect(
      row(
        relocate({
          mover: member('barbarian'),
          to: { x: 9, y: 9 },
          end: RelocateEnd.ARRIVED,
        })
      ).headline
    ).toBe('Barbarian is brought in under arrest.');
  });

  it('a passage names no place: the witness reads a slip away and an appearance (rpg-project#958)', () => {
    const passage = (end: RelocateEnd) =>
      row(
        relocate({
          mover: member('barbarian'),
          cause: 'dnd5e:consequences:relocate',
          end,
        })
      ).headline;
    expect(passage(RelocateEnd.LEFT)).toBe('Barbarian slips away.');
    expect(passage(RelocateEnd.ARRIVED)).toBe('Barbarian appears.');
    expect(passage(RelocateEnd.BOTH)).toBe('Barbarian slips away.');
    expect(
      row(
        relocate({
          mover: member('barbarian'),
          cause: 'dnd5e:consequences:relocate',
          end: RelocateEnd.LEFT,
        })
      ).eyebrow
    ).toBe('Moved');
    expect(
      row(relocate({ mover: member('barbarian'), end: RelocateEnd.LEFT }))
        .eyebrow
    ).toBe('Taken');
  });

  it('an unknown cause falls back to the generic words', () => {
    expect(
      row(
        relocate({
          mover: member('barbarian'),
          cause: 'dnd5e:consequences:banished',
          end: RelocateEnd.LEFT,
        })
      ).headline
    ).toBe('Barbarian is led away.');
    expect(
      row(
        relocate({
          mover: member('barbarian'),
          cause: 'dnd5e:consequences:banished',
          end: RelocateEnd.ARRIVED,
        })
      ).headline
    ).toBe('Barbarian is brought in.');
  });

  it('LEFT never shows a destination, even when a server sends one', () => {
    // A misbehaving server: LEFT, but with `to` and words set. Nothing of
    // either may reach this viewer's log, toast or cut.
    const left = relocate({
      mover: member('barbarian'),
      from: { x: 1, y: 1 },
      to: { x: 31, y: 47 },
      words: WORDS,
      end: RelocateEnd.LEFT,
    });
    const text = said(left);
    expect(text).not.toMatch(/31|47/);
    expect(text).not.toMatch(/cells/i);
    expect(text).not.toContain(WORDS);
    expect(ownRelocation([left], viewer)).toBeUndefined();
  });

  it('through a friend at shared view, marked like speech', () => {
    const seen = relocate(
      {
        mover: member('barbarian'),
        from: { x: 1, y: 1 },
        to: { x: 9, y: 9 },
        end: RelocateEnd.BOTH,
      },
      { via: ['bea'] }
    );
    expect(row(seen).eyebrow).toBe('Taken · through Bea');
  });

  it('refreshes: the mover re-reads where they are; anyone else the view', () => {
    expect(
      refreshKeysForAct(
        relocate({ mover: member(viewer), end: RelocateEnd.BOTH }),
        viewer
      )
    ).toEqual(['where', 'afford', 'turn', 'view', 'roster']);
    expect(
      refreshKeysForAct(
        relocate({ mover: member('barbarian'), end: RelocateEnd.LEFT }),
        viewer
      )
    ).toEqual(['view', 'roster']);
  });
});

describe('the arrest', () => {
  it('reads to the taken and to others, and names nobody wanted', () => {
    expect(row(arrest([viewer])).headline).toBe('You are under arrest.');
    expect(row(arrest([viewer, 'barbarian'])).headline).toBe(
      'You and Barbarian are under arrest.'
    );
    expect(row(arrest(['barbarian'])).headline).toBe('Barbarian is arrested.');
    expect(row(arrest(['barbarian', 'bea'])).headline).toBe(
      'Barbarian and Bea are arrested.'
    );
  });

  it('toasts for the taken; another’s arrest stays in the log', () => {
    expect(toastFor(arrest([viewer]), viewer, false)?.case).toBe('done-to-you');
    expect(toastFor(arrest(['barbarian']), viewer, false)).toBeNull();
  });
});

describe('the cut', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.unstubAllGlobals();
  });

  const own = relocate({
    mover: member(viewer),
    from: { x: 1, y: 1 },
    to: { x: 9, y: 9 },
    words: WORDS,
    end: RelocateEnd.BOTH,
  });

  it('starts only for the viewer’s own character', () => {
    expect(ownRelocation([own], viewer)).toEqual({
      key: 's:r1',
      words: WORDS,
      to: { x: 9, y: 9 },
    });
    const others = relocate({
      mover: member('barbarian'),
      to: { x: 9, y: 9 },
      words: WORDS,
      end: RelocateEnd.BOTH,
    });
    expect(ownRelocation([others], viewer)).toBeUndefined();
  });

  it('fades out, holds the words, fades in, and always ends', () => {
    const { result } = renderHook(() => useRelocateCut());
    act(() => result.current.start(ownRelocation([own], viewer)!));
    expect(result.current.cut?.phase).toBe('out');
    act(() => vi.advanceTimersByTime(CUT_OUT_MS));
    expect(result.current.cut?.phase).toBe('hold');
    act(() => vi.advanceTimersByTime(CUT_HOLD_MS));
    expect(result.current.cut?.phase).toBe('in');
    act(() => vi.advanceTimersByTime(CUT_IN_MS));
    expect(result.current.cut).toBeNull();
    act(() => vi.advanceTimersByTime(CUT_MAX_MS));
    expect(result.current.cut).toBeNull();
  });

  it('reduced motion cuts without the fade', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
    );
    const { result } = renderHook(() => useRelocateCut());
    act(() => result.current.start(ownRelocation([own], viewer)!));
    expect(result.current.cut).toMatchObject({ phase: 'hold', reduced: true });
    render(<RelocateCutOverlay cut={result.current.cut} />);
    const veil = screen.getByTestId('relocate-cut');
    expect(veil.style.animation).toBe('');
    expect(veil).toHaveTextContent(WORDS);
    act(() => vi.advanceTimersByTime(CUT_HOLD_MS));
    expect(result.current.cut).toBeNull();
  });

  it('the veil shows the words while dark and takes every pointer', () => {
    const behind = vi.fn();
    render(
      <div onClick={behind} onPointerDown={behind}>
        <RelocateCutOverlay
          cut={{ key: 'k', words: WORDS, phase: 'hold', reduced: false }}
        />
      </div>
    );
    const veil = screen.getByTestId('relocate-cut');
    expect(veil).toHaveTextContent(WORDS);
    fireEvent.pointerDown(veil);
    fireEvent.click(veil);
    expect(behind).not.toHaveBeenCalled();
  });
});

describe('the walk-off (for show, never a move)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const own = relocate({
    mover: member(viewer),
    from: { x: 0, y: 0 },
    to: { x: 9, y: 0 },
    words: WORDS,
    end: RelocateEnd.BOTH,
  });

  it('plays only in the fade-out, toward `to`, and never with reduced motion', () => {
    const start = ownRelocation([own], viewer)!;
    expect(walkOffFor({ ...start, phase: 'out', reduced: false })).toEqual({
      key: start.key,
      to: { x: 9, y: 0 },
      durationMs: CUT_OUT_MS,
    });
    expect(
      walkOffFor({ ...start, phase: 'hold', reduced: false })
    ).toBeUndefined();
    expect(
      walkOffFor({ ...start, phase: 'in', reduced: false })
    ).toBeUndefined();
    expect(
      walkOffFor({ ...start, phase: 'out', reduced: true })
    ).toBeUndefined();
    expect(walkOffFor(null)).toBeUndefined();
  });

  it('drifts about two cells in a straight line, never past `to`, eased', () => {
    const from = Object.freeze({ x: 0, y: 0, z: 0 });
    const to = Object.freeze({ x: 9, y: -9, z: 0 });
    const drift = driftToward('k', from, to, 1, CUT_OUT_MS)!;
    const a = cubeToWorld(from, 1);
    const b = cubeToWorld(to, 1);
    const toward = Math.atan2(b.z - a.z, b.x - a.x);
    expect(Math.atan2(drift.z, drift.x)).toBeCloseTo(toward);
    expect(Math.hypot(drift.x, drift.z)).toBeCloseTo(2 * Math.sqrt(3));
    expect(driftAt(drift, 0)).toEqual({ x: 0, z: 0 });
    expect(driftAt(drift, CUT_OUT_MS)).toEqual({ x: drift.x, z: drift.z });
    // One cell away: it stops at `to`, not past it.
    const near = driftToward('n', from, { x: 1, y: -1, z: 0 }, 1, 100)!;
    const end = cubeToWorld({ x: 1, y: -1, z: 0 }, 1);
    expect(Math.hypot(near.x, near.z)).toBeCloseTo(
      Math.hypot(end.x - a.x, end.z - a.z)
    );
    expect(driftToward('z', from, from, 1, 100)).toBeUndefined();
  });

  it('never changes the stored position: the positions it reads stay as they were', () => {
    const position = Object.freeze({ x: 2, y: -3, z: 1 });
    const before = { ...position };
    driftToward('k', position, { x: 9, y: -9, z: 0 }, 1, CUT_OUT_MS);
    expect(position).toEqual(before);
  });

  it('a cut ended by its bound leaves no offset behind', () => {
    const { result } = renderHook(() => useRelocateCut());
    act(() => result.current.start(ownRelocation([own], viewer)!));
    expect(walkOffFor(result.current.cut)).toBeDefined();
    act(() => vi.advanceTimersByTime(CUT_MAX_MS));
    expect(result.current.cut).toBeNull();
    expect(walkOffFor(result.current.cut)).toBeUndefined();
    expect(driftAt(undefined, 1e6)).toEqual({ x: 0, z: 0 });
  });
});

// ---------------------------------------------------------------------------
// The cut from the pieces of one ACT (rpg-project#1325, the fix to 6g of
// #989): a status's pieces are separate record entries, so they arrive as
// separate runs (one act, its own id and `run_end`) sharing only the act tag.
// Every test delivers them that way, through `accept`, the one door the stream
// hands a run to.
// ---------------------------------------------------------------------------

describe('the cut played from the pieces of one act', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.unstubAllGlobals();
  });

  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  /** What the stream does: one `accept` per run, in order. */
  function deliver(
    hook: { result: { current: ReturnType<typeof useRelocateCut> } },
    acts: Act[],
    source: 'live' | 'catchup' = 'live'
  ) {
    for (const run of runsOf(acts)) {
      act(() => hook.result.current.accept(run, viewer, source));
    }
  }
  function play(acts: Act[], source: 'live' | 'catchup' = 'live') {
    const hook = renderHook(() => useRelocateCut());
    deliver(hook, acts, source);
    return hook;
  }
  const shownWords = (cut: RelocateCut | null) => {
    const view = render(<RelocateCutOverlay cut={cut} />);
    const text = view.container.textContent;
    view.unmount();
    return text;
  };

  it('1. the operator’s run: thirteen runs, one act each; out, the march in the dark, the camera at `to`, in, gone', () => {
    const march = theMarch();
    expect(runsOf(march)).toHaveLength(13);
    const hook = renderHook(() => useRelocateCut());
    const { result } = hook;
    // Everything before the fade out starts nothing.
    deliver(hook, march.slice(0, 3));
    expect(result.current.cut).toBeNull();
    deliver(hook, march.slice(3, 4));
    expect(result.current.cut?.phase).toBe('out');
    deliver(hook, march.slice(4)); // the words, the clocks, the move, the fade in
    advance(CUT_OUT_MS - 1);
    expect(result.current.cut?.phase).toBe('out');
    advance(1);
    expect(result.current.cut).toMatchObject({
      phase: 'hold',
      words: MARCH,
      to: { x: 9, y: 9 },
    });
    expect(shownWords(result.current.cut)).toBe(MARCH);
    advance(CUT_HOLD_MS - 1);
    expect(result.current.cut?.phase).toBe('hold');
    advance(1);
    expect(result.current.cut?.phase).toBe('in');
    advance(CUT_IN_MS);
    expect(result.current.cut).toBeNull();
  });

  it('2. two sets of words, each its own run: each in its order, each for its hold, never both; no camera', () => {
    const { result } = play([
      fadeOutPiece(),
      wordsPiece('You sleep on the bench.'),
      wordsPiece('Dawn. The warden kicks your boot.'),
      fadeInPiece(),
    ]);
    expect(result.current.cut?.to).toBeUndefined();
    advance(CUT_OUT_MS);
    expect(result.current.cut).toMatchObject({
      phase: 'hold',
      words: 'You sleep on the bench.',
    });
    expect(shownWords(result.current.cut)).toBe('You sleep on the bench.');
    advance(CUT_HOLD_MS - 1);
    expect(result.current.cut?.words).toBe('You sleep on the bench.');
    advance(1);
    expect(result.current.cut).toMatchObject({
      phase: 'hold',
      words: 'Dawn. The warden kicks your boot.',
    });
    expect(shownWords(result.current.cut)).toBe(
      'Dawn. The warden kicks your boot.'
    );
    expect(walkOffFor(result.current.cut)).toBeUndefined();
    advance(CUT_HOLD_MS);
    expect(result.current.cut?.phase).toBe('in');
    advance(CUT_IN_MS);
    expect(result.current.cut).toBeNull();
  });

  it('3. words that arrive late: the dark holds, then the words are shown, then the fade in', () => {
    const hook = play([fadeOutPiece()]);
    const { result } = hook;
    advance(CUT_OUT_MS); // nothing else delivered: the dark holds once
    expect(result.current.cut).toMatchObject({ phase: 'hold', words: '' });
    advance(CUT_HOLD_MS / 2);
    deliver(hook, [wordsPiece(MARCH), fadeInPiece()]);
    // The blank hold runs its course; the words are held in their turn.
    expect(result.current.cut).toMatchObject({ phase: 'hold', words: '' });
    advance(CUT_HOLD_MS / 2);
    expect(result.current.cut).toMatchObject({ phase: 'hold', words: MARCH });
    advance(CUT_HOLD_MS);
    expect(result.current.cut?.phase).toBe('in');
    advance(CUT_IN_MS);
    expect(result.current.cut).toBeNull();
  });

  it('3b. words that arrive while an earlier words are held are held after it', () => {
    const hook = play([fadeOutPiece(), wordsPiece('First.')]);
    const { result } = hook;
    advance(CUT_OUT_MS + 10);
    deliver(hook, [wordsPiece('Second.')]);
    expect(result.current.cut?.words).toBe('First.');
    advance(CUT_HOLD_MS - 10);
    expect(result.current.cut?.words).toBe('Second.');
    advance(CUT_HOLD_MS);
    expect(result.current.cut?.phase).toBe('in');
  });

  it('4. it always ends: the fade out alone is out, one dark hold, in, gone; the bound ends it when the timers cannot', () => {
    const { result } = play([fadeOutPiece()]);
    expect(result.current.cut?.phase).toBe('out');
    advance(CUT_OUT_MS);
    expect(result.current.cut).toMatchObject({ phase: 'hold', words: '' });
    advance(CUT_HOLD_MS);
    expect(result.current.cut?.phase).toBe('in');
    advance(CUT_IN_MS);
    expect(result.current.cut).toBeNull();

    // The bound alone: it is computed from the holds taken on so far.
    expect(cutMaxMs(2)).toBe(
      CUT_OUT_MS + 2 * CUT_HOLD_MS + CUT_IN_MS + (CUT_MAX_MS - 3000)
    );
    expect(cutMaxMs(1)).toBe(CUT_MAX_MS);
    const long = play([
      fadeOutPiece(),
      wordsPiece('A.'),
      wordsPiece('B.'),
      wordsPiece('C.'),
    ]);
    advance(cutMaxMs(3));
    expect(long.result.current.cut).toBeNull();
  });

  it('4b. the bound is capped: words beyond eight are not shown', () => {
    const many = Array.from({ length: 10 }, (_, i) => wordsPiece(`W${i}.`));
    const { result } = play([fadeOutPiece(), ...many, fadeInPiece()]);
    advance(CUT_OUT_MS + 7 * CUT_HOLD_MS);
    expect(result.current.cut).toMatchObject({ phase: 'hold', words: 'W7.' });
    advance(CUT_HOLD_MS);
    expect(result.current.cut?.phase).toBe('in');
    advance(CUT_IN_MS);
    expect(result.current.cut).toBeNull();
  });

  it('5. pieces with no cut to join play nothing', () => {
    expect(play([wordsPiece(MARCH)]).result.current.cut).toBeNull();
    expect(play([fadeInPiece()]).result.current.cut).toBeNull();
    // Words for ANOTHER act while a cut plays are not added to it.
    const hook = play([fadeOutPiece()]);
    deliver(hook, [wordsPiece('Not yours.', { tag: 'speak:OTHER' })]);
    advance(CUT_OUT_MS);
    expect(hook.result.current.cut).toMatchObject({ phase: 'hold', words: '' });
    advance(CUT_HOLD_MS);
    expect(hook.result.current.cut?.phase).toBe('in');
    // Nor does a relocation of another act give the camera its target.
    const other = play([fadeOutPiece()]);
    deliver(other, [relocatePiece({ tag: 'speak:OTHER' })]);
    expect(other.result.current.cut?.to).toBeUndefined();
    // An act with no tag joins nothing.
    const bare = play([fadeOutPiece({ tag: '' })]);
    deliver(bare, [wordsPiece('Bare.', { tag: '' })]);
    advance(CUT_OUT_MS);
    expect(bare.result.current.cut?.words).toBe('');
  });

  it('5b. words after the fade in has begun are not shown by the cut', () => {
    const hook = play([fadeOutPiece(), wordsPiece(MARCH)]);
    advance(CUT_OUT_MS + CUT_HOLD_MS);
    expect(hook.result.current.cut?.phase).toBe('in');
    deliver(hook, [wordsPiece('Too late.')]);
    advance(CUT_IN_MS);
    expect(hook.result.current.cut).toBeNull();
  });

  it('5c. a new fade out for a different act replaces the cut that plays', () => {
    const hook = play([fadeOutPiece(), wordsPiece('Old.')]);
    deliver(hook, [
      fadeOutPiece({ tag: 'speak:NEXT' }),
      wordsPiece('New.', { tag: 'speak:NEXT' }),
    ]);
    advance(CUT_OUT_MS);
    expect(hook.result.current.cut?.words).toBe('New.');
  });

  it('6. an old relocation is as it was: its own words alone play the old cut; none, no cut', () => {
    const old = play([relocatePiece({ words: WORDS })]);
    expect(old.result.current.cut).toMatchObject({
      phase: 'out',
      words: WORDS,
      to: { x: 9, y: 9 },
    });
    advance(CUT_OUT_MS);
    expect(old.result.current.cut).toMatchObject({
      phase: 'hold',
      words: WORDS,
    });
    advance(CUT_HOLD_MS);
    expect(old.result.current.cut?.phase).toBe('in');
    advance(CUT_IN_MS);
    expect(old.result.current.cut).toBeNull();
    expect(play([relocatePiece()]).result.current.cut).toBeNull();
  });

  it('7. somebody else’s pieces start nothing', () => {
    expect(play(theMarch({ who: 'barbarian' })).result.current.cut).toBeNull();
  });

  it('8. reduced motion: no fade, the words held, then the view is back', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }))
    );
    const { result } = play([
      fadeOutPiece(),
      wordsPiece('First.'),
      wordsPiece(MARCH),
      relocatePiece(),
      fadeInPiece(),
    ]);
    advance(0); // the burst is in: the first words are held
    expect(result.current.cut).toMatchObject({
      phase: 'hold',
      reduced: true,
      words: 'First.',
      to: { x: 9, y: 9 },
    });
    const view = render(<RelocateCutOverlay cut={result.current.cut} />);
    expect(screen.getByTestId('relocate-cut').style.animation).toBe('');
    expect(view.container).toHaveTextContent('First.');
    advance(CUT_HOLD_MS);
    expect(result.current.cut).toMatchObject({ phase: 'hold', words: MARCH });
    advance(CUT_HOLD_MS);
    expect(result.current.cut).toBeNull();
  });

  it('9. catch-up plays nothing, the same runs live play', () => {
    const march = theMarch();
    expect(play(march, 'catchup').result.current.cut).toBeNull();
    expect(play(march, 'live').result.current.cut).not.toBeNull();
  });
});

describe('the log, with the pieces of one act (rpg-project#1325)', () => {
  it('10. shown words read as the words; a fade has no line; the act’s relocation adds no second sentence', () => {
    expect(describeAct(wordsPiece(MARCH), context)?.headline).toBe(MARCH);
    expect(describeAct(fadeOutPiece(), context)).toBeNull();
    expect(describeAct(fadeInPiece(), context)).toBeNull();
    const march = theMarch();
    const moved = march.find((a) => a.body.case === 'relocate')!;
    // Beside no shown words it reads as today.
    expect(describeAct(moved, context)?.headline).toBe('You are led away.');
    expect(describeAct(moved, context, [moved])?.headline).toBe(
      'You are led away.'
    );
    // Beside the viewer's shown words, in its act, it adds nothing.
    expect(describeAct(moved, context, march)).toBeNull();
    // A relocation with its own words reads exactly as today.
    const own = relocatePiece({ words: WORDS });
    expect(describeAct(own, context, [...march, own])?.headline).toBe(WORDS);
    // Another member's shown words are not the viewer's line.
    expect(
      describeAct(moved, context, [wordsPiece(MARCH, { who: 'bea' })])?.headline
    ).toBe('You are led away.');
  });
});
