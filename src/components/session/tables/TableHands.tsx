import type { UseTableHandsResult } from '@/api/useTableHands';
import { formatMoney } from '@/utils/money';
import {
  TableStepKind,
  type TableStepAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { TableHandResult } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useEffect, useRef, useState } from 'react';
import { resolveName } from '../participantNames';
import styles from './TablePanel.module.css';
import { ResultSeats } from './TableResult';

export interface TableHandsProps {
  tableId: string;
  source: Pick<UseTableHandsResult, 'hands' | 'read' | 'error'> & {
    loading?: boolean;
  };
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  sides: number;
  /** The game lists dice: a row's total and a seat's dice are drawn only then. */
  dice?: boolean;
  /** The step being shown, and whether more are queued behind it. */
  playing: TableStepAct | null;
  behind: boolean;
}

/** One line of the list: hand, winners, the winner's total, the pot. */
function rowLine(
  hand: TableHandResult,
  viewer: string,
  names: ReadonlyMap<string, string>,
  dice: boolean
): string {
  const winners =
    hand.winnerMemberIds.length > 0
      ? hand.winnerMemberIds
          .map((id) => resolveName(names as Map<string, string>, id, viewer))
          .join(' and ')
      : 'no one';
  const seat = hand.seats.find((s) => s.memberId === hand.winnerMemberIds[0]);
  const total =
    hand.winnerMemberIds.length === 0 || !dice
      ? ''
      : seat
        ? ` · total ${seat.total}`
        : ' · part of this result could not be read';
  return `Hand ${hand.handNumber} · ${winners}${total} · pot ${formatMoney(hand.potCopper)}`;
}

/**
 * "Hands this sitting": the hands the server kept, newest first. It reads on
 * open, and again after a settled or voided step has played and the queue is
 * empty. It shows what was read and works nothing out.
 */
export function TableHands({
  tableId,
  source,
  viewerMember,
  memberNames,
  sides,
  dice = true,
  playing,
  behind,
}: TableHandsProps) {
  const { read } = source;
  const [open, setOpen] = useState(false);
  const settled = useRef(false);

  useEffect(() => {
    if (
      playing &&
      (playing.kind === TableStepKind.SETTLED ||
        playing.kind === TableStepKind.VOIDED)
    ) {
      settled.current = true;
    }
    if (settled.current && !behind) {
      settled.current = false;
      if (open) void read();
    }
  }, [playing, behind, open, read]);

  // The raw error is for the console; the player reads a plain sentence.
  const { error } = source;
  useEffect(() => {
    if (error) console.error('reading the past hands failed:', error);
  }, [error]);

  const hands = source.hands(tableId);
  return (
    <details
      className={styles.hint}
      data-testid="table-hands"
      onToggle={(e) => {
        const next = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(next);
        if (next) void read();
      }}
    >
      <summary>Hands this sitting</summary>
      {source.error ? (
        <div role="alert">
          The past hands could not be read. Try again in a moment.
        </div>
      ) : hands === null ? (
        source.loading ? (
          <div role="status">Reading the hands…</div>
        ) : null
      ) : hands.length === 0 ? (
        <div>No hands finished yet this sitting</div>
      ) : (
        <ul>
          {hands.map((hand) => (
            <li key={hand.handNumber}>
              <details data-testid={`table-hand-${hand.handNumber}`}>
                <summary>
                  {rowLine(hand, viewerMember, memberNames, dice)}
                </summary>
                {hand.voided ? (
                  <div>No one took the pot</div>
                ) : (
                  <ResultSeats
                    result={hand}
                    viewerMember={viewerMember}
                    memberNames={memberNames}
                    sides={sides}
                    dice={dice}
                  />
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
