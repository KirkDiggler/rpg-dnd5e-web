/**
 * relocateCut — the viewer's own character set down elsewhere, as a CUT
 * (rpg-project#925). The operator: "I do like the cut away while walking off
 * and appearing in the cell".
 *
 * THE ACT ONLY ANIMATES; THE SNAPSHOTS PLACE. The character's position is
 * GetWhere's after the act's refresh (`actRefreshKeys`: where, view, …); the
 * cut hides that jump: the view fades out with the authored words, the
 * camera is pointed at `to` while it is dark, and the view fades back in on
 * the character. Input is not accepted while it plays, and it ALWAYS ends:
 * every phase is a timer, and the whole cut is bounded. With reduced motion
 * it cuts without the fade: the words hold, then the view is simply back.
 */
import {
  ShowKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isOwnRelocation } from './relocateLine';

export const CUT_OUT_MS = 600;
export const CUT_HOLD_MS = 1800;
export const CUT_IN_MS = 600;
/** What a script's bound allows past its own phases. */
const CUT_SLACK_MS = 1000;

/**
 * The most a script of `holds` dark holds may run, whatever its timers do:
 * its phases and the slack. (A script with no words still holds once.)
 */
export function cutMaxMs(holds: number): number {
  return (
    CUT_OUT_MS + Math.max(1, holds) * CUT_HOLD_MS + CUT_IN_MS + CUT_SLACK_MS
  );
}

/** The one-hold cut never outlives this, whatever its timers do. */
export const CUT_MAX_MS = cutMaxMs(1);

export type RelocateCutPhase = 'out' | 'hold' | 'in';

export interface RelocateCut {
  /** The act's identity: one cut per relocation. */
  readonly key: string;
  /** The authored words, verbatim ('' when none were authored). */
  readonly words: string;
  /** Where the character was set down, when the act says (always, for the
   * mover's own version). */
  readonly to?: { readonly x: number; readonly y: number };
  readonly phase: RelocateCutPhase;
  /** No fade: the reduced-motion path. */
  readonly reduced: boolean;
}

/** What starts a cut: its words are one hold each, in order. */
export interface CutStart {
  readonly key: string;
  /** The words held in the dark, in order; a lone string is one hold. */
  readonly words: string | readonly string[];
  readonly to?: { readonly x: number; readonly y: number };
}

/** The viewer's own relocation in a run, if any: the cut's start. */
export function ownRelocation(
  run: readonly Act[],
  viewer: string
): Omit<RelocateCut, 'phase' | 'reduced'> | undefined {
  for (const act of run) {
    if (act.body.case !== 'relocate') continue;
    const relocate = act.body.value;
    if (!isOwnRelocation(relocate, viewer)) continue;
    return {
      key: `${act.session}:${act.id}`,
      words: relocate.words,
      ...(relocate.to ? { to: { x: relocate.to.x, y: relocate.to.y } } : {}),
    };
  }
  return undefined;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** The cut's state and its starter. */
export function useRelocateCut(): {
  cut: RelocateCut | null;
  start: (from: CutStart) => void;
} {
  const [cut, setCut] = useState<RelocateCut | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
  };
  useEffect(() => clear, []);

  const start = useCallback((from: CutStart) => {
    clear();
    const reduced = prefersReducedMotion();
    const said = typeof from.words === 'string' ? [from.words] : from.words;
    // A script with no words still holds the dark once: the place loads.
    const holds = said.length > 0 ? said : [''];
    const base = { key: from.key, ...(from.to ? { to: from.to } : {}) };
    const at = (ms: number, next: () => void) =>
      timers.current.push(setTimeout(next, ms));
    const mine = (change: (c: RelocateCut) => RelocateCut | null) => () =>
      setCut((c) => (c?.key === from.key ? change(c) : c));
    const shownWords = (i: number) => ({
      words: holds[i] ?? '',
      phase: 'hold' as const,
    });
    // Each hold, in order: the dark shows one words at a time.
    const holdsFrom = reduced ? 0 : CUT_OUT_MS;
    holds.forEach((_, i) => {
      if (i > 0 || !reduced) {
        at(
          holdsFrom + i * CUT_HOLD_MS,
          mine((c) => ({ ...c, ...shownWords(i) }))
        );
      }
    });
    const darkEnd = holdsFrom + holds.length * CUT_HOLD_MS;
    if (reduced) {
      setCut({ ...base, ...shownWords(0), reduced });
      at(darkEnd, () => setCut((c) => (c?.key === from.key ? null : c)));
    } else {
      setCut({ ...base, words: holds[0] ?? '', phase: 'out', reduced });
      at(
        darkEnd,
        mine((c) => ({ ...c, phase: 'in' }))
      );
      at(
        darkEnd + CUT_IN_MS,
        mine(() => null)
      );
    }
    // The bound: whatever happens to the timers above, the cut ends.
    at(
      cutMaxMs(holds.length),
      mine(() => null)
    );
  }, []);

  return { cut, start };
}

/**
 * THE WALK-OFF (rpg-project#925): while the view fades out, the viewer's own
 * figure walks a short way toward `to` — for show only (`presentationDrift`).
 * Only in the fade-out, never with reduced motion, and gone the moment the
 * cut moves on or ends, so a cut cut short by its bound leaves no offset.
 */
export function walkOffFor(
  cut: RelocateCut | null
):
  | { key: string; to: { x: number; y: number }; durationMs: number }
  | undefined {
  if (!cut || cut.reduced || cut.phase !== 'out' || !cut.to) return undefined;
  return { key: cut.key, to: cut.to, durationMs: CUT_OUT_MS };
}

/**
 * THE CUT FROM THE PIECES OF A RUN (rpg-project#989, slice 6g). A LIVE run
 * for the viewer answers the script to play, or nothing. The pieces that
 * count are the viewer's own: `show` acts for their screen and a relocation
 * of their own character.
 *
 * - A fade out plays: out, each shown words in order (one dark hold when
 *   there are none), in. The camera is pointed at an own relocation's `to`.
 *   The cut closes itself with its fade in whether or not one was sent.
 * - A fade in with no fade out plays nothing.
 * - An own relocation with its own words and nothing shown is the old cut.
 * - An own relocation with no words and nothing shown plays nothing: the
 *   author wrote no fade, so the character is simply in the new place.
 * - A catch-up page replays history already lived: nothing plays.
 */
export function cutFromRun(
  run: readonly Act[],
  viewer: string,
  source: 'live' | 'catchup'
): CutStart | undefined {
  if (source !== 'live' || !viewer) return undefined;
  const mine = run.filter(
    (act) => act.body.case === 'show' && act.body.value.member?.id === viewer
  );
  const own = ownRelocation(run, viewer);
  const to = own?.to ? { to: own.to } : {};
  const fadeOut = mine.find(
    (act) =>
      act.body.case === 'show' && act.body.value.show === ShowKind.FADE_OUT
  );
  if (!fadeOut) {
    // No fade, no shown cut: only an own relocation that brings its words.
    return own?.words ? { key: own.key, words: [own.words], ...to } : undefined;
  }
  const said = mine.flatMap((act) =>
    act.body.case === 'show' &&
    act.body.value.show === ShowKind.WORDS &&
    act.body.value.words
      ? [act.body.value.words]
      : []
  );
  const held = said.length === 0 && own?.words ? [own.words] : said;
  return { key: `${fadeOut.session}:${fadeOut.id}`, words: held, ...to };
}
