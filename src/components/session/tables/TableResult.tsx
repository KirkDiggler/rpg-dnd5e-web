import type { TableHandResult } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { resolveName } from '../participantNames';
import { DieFace } from './DieFace';
import { type GameWords } from './gameWords';
import styles from './TablePanel.module.css';
import { resultWords } from './tableResult';

export interface TableResultProps {
  result: TableHandResult;
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  sides: number;
  /** The game lists dice: kept dice and totals are drawn only then. */
  dice: boolean;
  /** The game's own names (`TableGame.words`); absent draws today's words. */
  words?: GameWords;
}

/** One row per seat still in at the close: its dice, its total, a Winner badge. */
export function ResultSeats({
  result,
  viewerMember,
  memberNames,
  sides,
  dice,
}: TableResultProps) {
  const winners = new Set(result.winnerMemberIds);
  return (
    <ul className={styles.seats}>
      {result.seats.map((seat) => (
        <li
          key={seat.memberId}
          className={styles.seat}
          data-testid={`table-result-seat-${seat.memberId}`}
        >
          {winners.has(seat.memberId) && (
            <span className={styles.badge}>Winner</span>
          )}
          <span className={styles.seatName}>
            {resolveName(
              memberNames as Map<string, string>,
              seat.memberId,
              viewerMember
            )}
          </span>
          {dice &&
            (seat.kept.length > 0 ? (
              <span className={styles.kept}>
                {seat.kept.map((face, i) => (
                  <DieFace key={i} face={face} sides={sides} size="small" />
                ))}
              </span>
            ) : (
              <span className={styles.hint}>no dice kept</span>
            ))}
          {dice && <span className={styles.total}>Total {seat.total}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The moment a hand's result is shown: who won, then every seat's dice. */
export function TableResult(props: TableResultProps) {
  const { result, viewerMember, memberNames } = props;
  const words = resultWords(
    result,
    viewerMember,
    (id) => memberNames.get(id) ?? id,
    { dice: props.dice, words: props.words }
  );
  return (
    <div data-testid="table-result-block">
      <div role="status" className={styles.step} data-testid="table-result">
        {words.headline}
        {words.detail ? ` · ${words.detail}` : ''}
      </div>
      <ResultSeats {...props} />
    </div>
  );
}
