import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useEffect, useRef } from 'react';

/** When my last Roll was sent and answered, so the beat is measured from the answer. */
export type RollAck = { at: number } | 'pending' | null;

/** The refusal the server gives a Show that came too early. */
const TOO_EARLY = /long enough/i;
/** How long to wait before the one retry of an early Show. */
export const SHOW_RETRY_MS = 600;

/**
 * A key for my roll while it is under the cup and I can see my faces, or
 * null. The faces and the dice already kept tell one roll from the next.
 */
export function myCupKey(table: GameTable, member: string): string | null {
  const seat = table.hand?.seats.find((s) => s.memberId === member);
  if (!seat?.underCup || seat.rolled.length === 0) return null;
  return `${table.handsPlayed}|${seat.kept.join(',')}|${seat.rolled.join(',')}`;
}

export interface UseCupShowArgs {
  table: GameTable;
  viewerMember: string;
  /** Steps are still queued; the table shown is not the latest. */
  behind: boolean;
  rollAck: RollAck;
  send: () => Promise<void>;
  onFail: (error: unknown) => void;
}

/**
 * An honest roll is Roll, then Show. There is no Show button: the client
 * sends it by itself once the game's beat has passed since my roll was
 * answered. The server judges the beat; this only waits, and sends no time
 * and no faces. An early refusal is retried once, never looped.
 */
export function useCupShow({
  table,
  viewerMember,
  behind,
  rollAck,
  send,
  onFail,
}: UseCupShowArgs): void {
  const key = myCupKey(table, viewerMember);
  const beatMs = (table.game?.rollBeatSeconds ?? 0) * 1000;
  const sentFor = useRef<string | null>(null);
  const retry = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ send, onFail });
  latest.current = { send, onFail };

  useEffect(() => {
    if (!key) {
      sentFor.current = null;
      if (retry.current !== null) {
        clearTimeout(retry.current);
        retry.current = null;
      }
    }
  }, [key]);
  useEffect(
    () => () => {
      if (retry.current !== null) clearTimeout(retry.current);
    },
    []
  );

  useEffect(() => {
    // Steps still queued may hold my own Shown, which would settle this.
    if (!key || behind || rollAck === 'pending') return;
    if (sentFor.current === key) return;
    // No answer on record is a reload: the beat has likely passed.
    const waited = rollAck ? Date.now() - rollAck.at : beatMs;
    const timer = setTimeout(
      () => {
        sentFor.current = key;
        void (async () => {
          try {
            await latest.current.send();
          } catch (error) {
            const early =
              error instanceof Error && TOO_EARLY.test(error.message);
            if (!early) {
              latest.current.onFail(error);
              return;
            }
            retry.current = setTimeout(() => {
              retry.current = null;
              void latest.current.send().catch(latest.current.onFail);
            }, SHOW_RETRY_MS);
          }
        })();
      },
      Math.max(0, beatMs - waited)
    );
    return () => clearTimeout(timer);
  }, [key, behind, rollAck, beatMs]);
}
