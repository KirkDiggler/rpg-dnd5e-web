import { formatMoney } from '@/utils/money';
import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { resolveName } from '../participantNames';
import { DieFace } from './DieFace';
import { gameListsDice } from './gameListsDice';
import { wordFor } from './gameWords';
import styles from './TablePanel.module.css';

export interface TableSeatsProps {
  table: GameTable;
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  walletCopper?: number;
  /** Names only: nobody is "You" (the studio draws the table for the author). */
  plainNames?: boolean;
}

/** The seats around the table, in table order. Every number is the server's. */
export function TableSeats({
  table,
  viewerMember,
  memberNames,
  walletCopper,
  plainNames = false,
}: TableSeatsProps) {
  const hand = table.hand;
  const sides = table.game?.sides ?? 0;
  const dice = gameListsDice(table.game);
  return (
    <ul className={styles.seats}>
      {table.seats.map((seat) => {
        const entry = hand?.seats.find((s) => s.memberId === seat.memberId);
        const cupped = !!entry?.underCup && seat.memberId !== viewerMember;
        const badges: string[] = [];
        if (seat.memberId === table.buttonMemberId)
          badges.push(
            wordFor(table.game?.words, 'button', 'one', 'Button', true)
          );
        if (hand && seat.memberId === hand.activeMemberId)
          badges.push(wordFor(table.game?.words, 'turn', 'one', 'Turn', true));
        if (seat.sittingOut) badges.push('Sitting out');
        if (hand && !entry)
          badges.push(
            `Not in this ${wordFor(table.game?.words, 'hand', 'one', 'hand')}`
          );
        if (entry?.done) badges.push('Done');
        const coins = seat.guard
          ? formatMoney(seat.purseCopper)
          : seat.memberId === viewerMember && walletCopper !== undefined
            ? formatMoney(walletCopper)
            : null;
        return (
          <li
            key={seat.memberId}
            className={styles.seat}
            data-testid={`table-seat-${seat.memberId}`}
          >
            {badges.map((b) => (
              <span key={b} className={styles.badge}>
                {b}
              </span>
            ))}
            <span className={styles.seatName}>
              {resolveName(
                memberNames as Map<string, string>,
                seat.memberId,
                plainNames ? '' : viewerMember
              )}
            </span>
            <span className={styles.seatRole}>
              {seat.guard ? 'Guard' : 'Player'}
            </span>
            {coins !== null && <span className={styles.coins}>{coins}</span>}
            {entry && (
              <>
                {dice && (
                  <span className={styles.kept}>
                    {entry.kept.map((face, i) => (
                      <DieFace key={i} face={face} sides={sides} size="small" />
                    ))}
                  </span>
                )}
                {cupped && (
                  <span
                    className={styles.badge}
                    role="img"
                    aria-label="A roll under the cup"
                    data-testid={`table-cup-${seat.memberId}`}
                  >
                    Under the cup
                  </span>
                )}
                {dice && (
                  <span className={styles.total}>Total {entry.total}</span>
                )}
              </>
            )}
            {table.scores
              .filter((s) => s.memberId === seat.memberId)
              .map((s, i) => (
                <span
                  key={`${i}:${s.name}`}
                  className={styles.total}
                  data-testid="table-seat-score"
                >
                  {s.name}: {s.value}
                </span>
              ))}
          </li>
        );
      })}
    </ul>
  );
}
