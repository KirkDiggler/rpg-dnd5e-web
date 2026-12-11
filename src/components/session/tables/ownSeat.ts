import { stepActId } from '@/api/useTables';
import { create } from '@bufbuild/protobuf';
import {
  TableStepKind,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useEffect, useRef, useState } from 'react';
import { tableStepLine, type TableStepLine } from './tableStepLine';

/**
 * Which hand a table is showing: the open hand, or the one that just closed
 * (so my lines stay through its result), and null when no hand has been dealt.
 */
export function handKey(table: GameTable): string | null {
  if (table.hand) return `${table.id}|${table.handsPlayed}`;
  if (table.lastHand) return `${table.id}|${table.lastHand.handNumber - 1}`;
  return null;
}

interface OwnFlags {
  key: string | null;
  watching: boolean;
  turned: boolean;
  /** My turns left this hand, when the game writes a limit: only ever down. */
  turnsLeft: number | undefined;
}

/** The count only goes down within a hand: an absent count (a public step) or a
 * larger one (a stale view) never raises what is known. */
function lowerCount(
  known: number | undefined,
  seen: number | undefined
): number | undefined {
  if (known === undefined) return seen;
  if (seen === undefined) return known;
  return Math.min(known, seen);
}

/**
 * The table with my own seat's `watching` and `turned` kept for the hand.
 *
 * The server sets those two only in a view built for me (my move's answer, a
 * table read, my own watched or turned step); a public step's table carries
 * them for no one. Once my seat has said watching or turned, it stays so
 * until the next hand is dealt, so a later public step cannot offer Watch or
 * Turn again. A table read that says so sets it afresh.
 *
 * My `turnsLeft` is kept the same way, but only ever lower within a hand: a
 * public step carries none, and a stale count never raises it.
 */
export function useOwnSeatFlags(table: GameTable, member: string): GameTable {
  const key = handKey(table);
  const mine = table.hand?.seats.find((s) => s.memberId === member);
  const [flags, setFlags] = useState<OwnFlags>({
    key,
    watching: !!mine?.watching,
    turned: !!mine?.turned,
    turnsLeft: mine?.turnsLeft,
  });
  let next = flags;
  if (flags.key !== key) {
    next = {
      key,
      watching: !!mine?.watching,
      turned: !!mine?.turned,
      turnsLeft: mine?.turnsLeft,
    };
  } else {
    const turnsLeft = lowerCount(flags.turnsLeft, mine?.turnsLeft);
    if (
      (mine?.watching && !flags.watching) ||
      (mine?.turned && !flags.turned) ||
      turnsLeft !== flags.turnsLeft
    ) {
      next = {
        key,
        watching: flags.watching || !!mine?.watching,
        turned: flags.turned || !!mine?.turned,
        turnsLeft,
      };
    }
  }
  if (next !== flags) setFlags(next);

  if (!mine || !table.hand) return table;
  if (
    mine.watching === next.watching &&
    mine.turned === next.turned &&
    mine.turnsLeft === next.turnsLeft
  ) {
    return table;
  }
  return create(GameTableSchema, {
    ...table,
    hand: {
      ...table.hand,
      seats: table.hand.seats.map((s) =>
        s.memberId === member
          ? {
              ...s,
              watching: next.watching,
              turned: next.turned,
              turnsLeft: next.turnsLeft,
            }
          : s
      ),
    },
  });
}

export interface PrivateLine {
  headline: string;
  detail: string;
  roll?: TableStepLine['roll'];
  formula?: string;
}

const PRIVATE_KINDS: ReadonlySet<TableStepKind> = new Set([
  TableStepKind.WATCHED,
  TableStepKind.TURNED,
  TableStepKind.SPOTTED,
  TableStepKind.SAVE_WORKING,
]);

/**
 * My own lines for the hand, in order: what I saw by watching, what I rolled
 * for a turn, a turn I spotted. Each arrives as a step told only to me and
 * would be replaced by the next step line, so they are kept here until the
 * next hand is dealt.
 */
export function usePrivateLines(
  playing: TableStepAct | null,
  table: GameTable,
  member: string,
  name: (id: string) => string,
  caughtUp: readonly TableStepAct[] = []
): readonly PrivateLine[] {
  const key = handKey(table);
  const [state, setState] = useState<{
    key: string | null;
    lines: readonly PrivateLine[];
  }>({ key, lines: [] });
  // A step is told once however often it is delivered: by the id of the act
  // that carried it (a replay after a server restart is the same id on a new
  // object). A step with no id can only be told apart by identity.
  const seenIds = useRef(new Set<string>());
  const seenObjects = useRef(new WeakSet<TableStepAct>());
  const firstTime = (step: TableStepAct): boolean => {
    const id = stepActId(step);
    if (id) {
      if (seenIds.current.has(id)) return false;
      seenIds.current.add(id);
      return true;
    }
    if (seenObjects.current.has(step)) return false;
    seenObjects.current.add(step);
    return true;
  };
  const latest = useRef({ key, name });
  latest.current = { key, name };

  let current = state;
  if (state.key !== key) {
    current = { key, lines: [] };
    setState(current);
  }

  // Steps a catch-up applied at once (a reload mid-hand): the lines of mine
  // that belong to the hand on show are kept; another seat's draw nothing.
  useEffect(() => {
    const entries: PrivateLine[] = [];
    for (const step of caughtUp) {
      if (!PRIVATE_KINDS.has(step.kind) || !step.table) continue;
      if (!firstTime(step)) continue;
      if (handKey(step.table) !== latest.current.key) continue;
      const line = tableStepLine(step, latest.current.name, { viewer: member });
      if (line)
        entries.push({
          headline: line.headline,
          detail: line.detail,
          roll: line.roll,
          formula: line.formula,
        });
    }
    if (entries.length > 0) {
      setState((prev) => ({
        key: prev.key,
        lines: [...prev.lines, ...entries],
      }));
    }
  }, [caughtUp, member]);

  useEffect(() => {
    if (!playing || !PRIVATE_KINDS.has(playing.kind)) return;
    if (!firstTime(playing)) return;
    const line = tableStepLine(playing, latest.current.name, {
      viewer: member,
    });
    if (!line) return;
    const entry = {
      headline: line.headline,
      detail: line.detail,
      roll: line.roll,
      formula: line.formula,
    };
    // The key was reset in render, before this effect, so prev is this hand's.
    setState((prev) => ({ key: prev.key, lines: [...prev.lines, entry] }));
  }, [playing, member]);

  return current.lines;
}
