import { formatMoney } from '@/utils/money';
import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { resolveName } from '../participantNames';
import { gameListsDice } from './gameListsDice';
import { wordFor } from './gameWords';
import styles from './TablePanel.module.css';
import { TableResult } from './TableResult';
import { TableSeats } from './TableSeats';
import skin from './TavernTable.module.css';

/** One step's words as the table shows them. */
export interface TableViewLine {
  headline: string;
  detail: string;
}

export interface TableViewProps {
  tavern?: { compact: boolean; toggle: () => void; history: ReactNode };
  table: GameTable;
  /** Whose eyes this is. With "" nobody is "You". */
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  /** The viewer's own coins. Informational. */
  walletCopper?: number;
  /** The result moment shows only when this is true (the play panel waits for
   * the last queued step to play). */
  showResult?: boolean;
  /** The step being shown, for its one line. */
  line?: TableViewLine | null;
  /** What goes under the step line: the play panel's controls and notices, or
   * the studio's read-only dice. */
  children?: ReactNode;
  testId?: string;
  /** Drawn in the flow of the page, not as the play screen's floating panel. */
  inline?: boolean;
  /** Names only: nobody is "You", for the author's view of someone's eyes. */
  plainNames?: boolean;
}

function statusLine(
  table: GameTable,
  viewerMember: string,
  memberNames: ReadonlyMap<string, string>,
  showResult: boolean
): string {
  const hand = table.hand;
  const words = table.game?.words;
  if (!hand) {
    return showResult && table.lastHand
      ? `${wordFor(words, 'hand', 'one', 'Hand', true)} ${table.lastHand.handNumber} is over`
      : `Between ${wordFor(words, 'hand', 'many', 'hands')}: any seated player can deal`;
  }
  if (!hand.activeMemberId)
    return `The ${wordFor(words, 'hand', 'one', 'hand')} is settling`;
  const go = wordFor(words, 'turn', 'one', 'turn');
  if (hand.activeMemberId === viewerMember) return `Your ${go}`;
  return `${resolveName(memberNames as Map<string, string>, hand.activeMemberId, viewerMember)}'s ${go}`;
}

/**
 * The table as it stands: header, money, legend, status, the result, the
 * seats and the step line. It holds no state and offers no move; the play
 * panel adds its controls under it and the studio its replay. Every number is
 * the server's.
 */
export function TableView({
  table,
  viewerMember,
  memberNames,
  walletCopper,
  showResult = true,
  line = null,
  children,
  testId = 'table-panel',
  tavern,
  inline = !!tavern,
  plainNames = false,
}: TableViewProps) {
  // Who "You" is: no one, in the author's view.
  const you = plainNames ? '' : viewerMember;
  const hand = table.hand;
  const game = table.game;
  const words = game?.words;
  const headline = game ? `${table.name} · ${game.name}` : table.name;
  const money = [
    // A game with no pot has a stake of 0; there is nothing to say about it.
    table.stakeCopper > 0
      ? `Stake ${formatMoney(table.stakeCopper)} ${wordFor(words, 'hand', 'a', 'a hand')}`
      : null,
    hand
      ? table.stakeCopper === 0 && hand.potCopper === 0
        ? null
        : `${wordFor(words, 'pot', 'one', 'Pot', true)} ${formatMoney(hand.potCopper)}`
      : table.carryCopper > 0
        ? `Carried to the next ${wordFor(words, 'pot', 'one', 'pot')} ${formatMoney(table.carryCopper)}`
        : null,
    `${wordFor(words, 'hand', 'many', 'Hands', true)} played ${table.handsPlayed}`,
  ].filter((part): part is string => part !== null);
  const legend =
    gameListsDice(game) && game
      ? `Scores ${game.faceScores.map((score, i) => `${i + 1}→${score}`).join(' ')} · ${game.lowWins ? 'lowest total wins' : 'highest total wins'}`
      : null;
  // A score with no seat belongs to the whole table; a seat's sits by the seat.
  const shared = table.scores.filter((s) => s.memberId === '');
  const result = showResult && !hand ? table.lastHand : undefined;

  const seats = (
    <TableSeats
      table={table}
      viewerMember={viewerMember}
      memberNames={memberNames}
      walletCopper={walletCopper}
      plainNames={plainNames}
    />
  );
  const panel = (
    <section
      className={
        tavern
          ? styles.tavern
          : inline
            ? styles.inline
            : `equip-popover hud-skin ${styles.panel}`
      }
      role="region"
      aria-label={`Table: ${table.name}`}
      data-testid={testId}
    >
      {!tavern && (
        <div className={inline ? styles.inlineHeader : 'equip-popover-header'}>
          {headline}
        </div>
      )}
      <div
        className={inline ? styles.body : `equip-popover-body ${styles.body}`}
      >
        <div className={styles.money}>{money.join(' · ')}</div>
        {legend && <div className={styles.legend}>{legend}</div>}
        <div className={styles.status} data-testid="table-status">
          {statusLine(table, you, memberNames, showResult)}
        </div>
        {result && (
          <TableResult
            result={result}
            viewerMember={you}
            memberNames={memberNames}
            sides={game?.sides ?? 0}
            words={words}
            dice={gameListsDice(game)}
          />
        )}
        {shared.length > 0 && (
          <ul className={styles.legend} data-testid="table-scores">
            {shared.map((s, i) => (
              <li key={`${i}:${s.name}`}>
                {s.name}: {s.value}
              </li>
            ))}
          </ul>
        )}
        {tavern && !tavern.compact ? (
          <details>
            <summary>Seat details</summary>
            {seats}
          </details>
        ) : (
          seats
        )}
        {line && (
          <div
            className={styles.step}
            data-testid="table-step"
            aria-live="polite"
          >
            {line.headline}
            {line.detail ? ` · ${line.detail}` : ''}
          </div>
        )}
        {children}
      </div>
    </section>
  );
  if (!tavern) return panel;
  return createPortal(
    <div className={`${skin.room} ${skin.live}`} data-compact={tavern.compact}>
      <header className={skin.header}>
        <h1>{headline}</h1>
        <button type="button" onClick={tavern.toggle}>
          {tavern.compact ? 'Table' : 'Compact'}
        </button>
      </header>
      <div className={skin.layout}>
        <div className={skin.stage}>{panel}</div>
        {tavern.history}
      </div>
    </div>,
    document.body
  );
}
