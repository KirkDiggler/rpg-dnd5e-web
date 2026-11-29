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

/** The most holds one cut takes on, however many words arrive. */
export const CUT_MAX_HOLDS = 8;

/** What `useRelocateCut` plays: one cut, its words still open to be added. */
interface Script {
  readonly key: string;
  /** `<session>:<act tag>` the pieces must carry to join; '' joins nothing. */
  readonly joins: string;
  readonly reduced: boolean;
  readonly startedAt: number;
  /** Words waiting to be held, in arrival order. */
  readonly queue: string[];
  /** The holds taken on so far (words, or the one blank hold). */
  holds: number;
  /** Holds shown so far. */
  shown: number;
  /** The fade in has begun: the cut takes nothing more. */
  closed: boolean;
}

/** The act a piece belongs to: its session and its act tag. */
function actOf(act: Act): string {
  return act.act ? `${act.session}:${act.act}` : '';
}

/** The cut's state, its starter, and the door a run is handed to. */
export function useRelocateCut(): {
  cut: RelocateCut | null;
  start: (from: CutStart) => void;
  /**
   * THE DOOR (rpg-project#1325): every live run the stream delivers. A run
   * is the acts of ONE record entry, so the pieces of one giving each arrive
   * in their own run, sharing only the act tag; the cut is assembled across
   * them. A catch-up page plays nothing.
   */
  accept: (
    run: readonly Act[],
    viewer: string,
    source: 'live' | 'catchup'
  ) => void;
} {
  const [cut, setCut] = useState<RelocateCut | null>(null);
  const script = useRef<Script | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const bound = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
    if (bound.current) clearTimeout(bound.current);
    bound.current = null;
    script.current = null;
  };
  useEffect(() => clear, []);

  /** The bound: whatever the timers do, the cut ends. Re-armed on a join. */
  const armBound = useCallback((s: Script) => {
    if (bound.current) clearTimeout(bound.current);
    const left =
      cutMaxMs(Math.min(s.holds, CUT_MAX_HOLDS)) - (Date.now() - s.startedAt);
    bound.current = setTimeout(
      () => {
        if (script.current !== s) return;
        clear();
        setCut((c) => (c?.key === s.key ? null : c));
      },
      Math.max(0, left)
    );
  }, []);

  /** Plays a script from its start; whatever played is replaced. */
  const play = useCallback(
    (from: {
      key: string;
      joins: string;
      words: readonly string[];
      to?: { x: number; y: number };
    }) => {
      clear();
      const reduced = prefersReducedMotion();
      const s: Script = {
        key: from.key,
        joins: from.joins,
        reduced,
        startedAt: Date.now(),
        queue: [...from.words],
        holds: from.words.length,
        shown: 0,
        closed: false,
      };
      script.current = s;
      const mine = (change: (c: RelocateCut) => RelocateCut | null) => () => {
        if (script.current !== s) return;
        setCut((c) => (c?.key === s.key ? change(c) : c));
      };
      const at = (ms: number, next: () => void) =>
        timers.current.push(setTimeout(next, ms));
      const end = () => {
        if (script.current !== s) return;
        script.current = null;
        if (bound.current) clearTimeout(bound.current);
        bound.current = null;
        setCut((c) => (c?.key === s.key ? null : c));
      };
      // The next hold: the words waiting, else the one blank hold when none
      // has been shown (the place loads), else the fade in.
      const step = () => {
        if (script.current !== s) return;
        let words = s.queue.shift();
        if (words === undefined && s.shown === 0) {
          s.holds = Math.max(s.holds, 1);
          words = '';
        }
        if (words !== undefined) {
          s.shown += 1;
          const shown = words;
          mine((c) => ({ ...c, words: shown, phase: 'hold' }))();
          at(CUT_HOLD_MS, step);
          return;
        }
        s.closed = true;
        if (reduced) {
          end();
          return;
        }
        mine((c) => ({ ...c, phase: 'in' }))();
        at(CUT_IN_MS, end);
      };
      const base = { key: s.key, ...(from.to ? { to: from.to } : {}) };
      if (reduced) {
        // No fade: the dark is up at once; the words that come in this same
        // tick (the stream hands over a burst of runs together) are held.
        setCut({ ...base, words: '', phase: 'hold', reduced });
        if (s.queue.length > 0) step();
        else at(0, step);
      } else {
        setCut({ ...base, words: s.queue[0] ?? '', phase: 'out', reduced });
        at(CUT_OUT_MS, step);
      }
      armBound(s);
    },
    [armBound]
  );

  const start = useCallback(
    (from: CutStart) =>
      play({
        key: from.key,
        joins: '',
        words: typeof from.words === 'string' ? [from.words] : from.words,
        ...(from.to ? { to: from.to } : {}),
      }),
    [play]
  );

  const accept = useCallback(
    (run: readonly Act[], viewer: string, source: 'live' | 'catchup') => {
      if (source !== 'live' || !viewer) return;
      for (const piece of run) {
        const tag = actOf(piece);
        const s = script.current;
        const joined =
          s !== null && !s.closed && tag !== '' && s.joins === tag ? s : null;
        if (piece.body.case === 'show') {
          const show = piece.body.value;
          if (show.member?.id !== viewer) continue;
          if (show.show === ShowKind.FADE_OUT) {
            play({
              key: `${piece.session}:${piece.id}`,
              joins: tag,
              words: [],
            });
          } else if (show.show === ShowKind.WORDS && show.words && joined) {
            // Beyond the cap the words stay in the log alone.
            if (joined.holds >= CUT_MAX_HOLDS) continue;
            joined.queue.push(show.words);
            joined.holds += 1;
            armBound(joined);
          }
        } else if (piece.body.case === 'relocate') {
          const own = ownRelocation([piece], viewer);
          if (!own) continue;
          if (joined) {
            // Joins the cut that plays: the camera's target.
            const to = own.to;
            if (to) {
              setCut((c) => (c?.key === joined.key ? { ...c, to } : c));
            }
          } else if (own.words) {
            // No cut to join: an old relocation brings its own words.
            play({
              key: own.key,
              joins: '',
              words: [own.words],
              ...(own.to ? { to: own.to } : {}),
            });
          }
        }
      }
    },
    [play, armBound]
  );

  return { cut, start, accept };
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
