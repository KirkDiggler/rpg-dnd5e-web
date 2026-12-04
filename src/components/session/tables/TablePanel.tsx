import type { UseTableHandsResult } from '@/api/useTableHands';
import type { TableMove } from '@/api/useTableMove';
import { formatMoney } from '@/utils/money';
import type { TableStepAct } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useEffect, useState } from 'react';
import { resolveName } from '../participantNames';
import { useOwnSeatFlags, usePrivateLines } from './ownSeat';
import { TableControls } from './TableControls';
import { TableDice } from './TableDice';
import { TableHands } from './TableHands';
import styles from './TablePanel.module.css';
import { TableResult } from './TableResult';
import { TableSeats } from './TableSeats';
import { tableControls } from './tableState';
import { tableStepLine } from './tableStepLine';
import { myCupKey, type RollAck, useCupShow } from './useCupShow';
import { turnDeadlineMs, useTurnPicker } from './useTurnPicker';

export interface TablePanelProps {
  table: GameTable;
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  /** The viewer's own coins (CharacterData.wallet.copper). Informational. */
  walletCopper?: number;
  /** The step being shown now, for its one line. */
  playing: TableStepAct | null;
  busy: boolean;
  /** The shown table is behind the latest received; moves wait for it. */
  behind?: boolean;
  /** The hands of the sitting, read on their own (a step never carries them). */
  pastHands?: Pick<UseTableHandsResult, 'hands' | 'read' | 'error'> & {
    loading?: boolean;
  };
  /** My last Roll's answer, so the beat is measured from it. */
  rollAck?: RollAck;
  /** Sends my Show; the panel has no Show button, the client sends it. */
  onShow?: (options: { timeoutMs: number }) => Promise<void>;
  /** A Show that failed for a reason other than being early. */
  onShowFailed?: (error: unknown) => void;
  /** A Show settled; its failure notice, if any, can go. */
  onShowSettled?: () => void;
  /** Turns a die under my cup; it reports its own refusal and never rejects. */
  onTurn?: (
    index: number,
    face: number,
    options: { timeoutMs: number }
  ) => Promise<void>;
  /** A Turn that was refused or failed. */
  onTurnFailed?: (error: unknown) => void;
  /** My TURNED step for this hand arrived: the turn went through. */
  onTurnSettled?: () => void;
  /** Steps the catch-up applied at once, for my own lines of this hand. */
  caughtUp?: readonly TableStepAct[];
  /** A refused move, already in plain words. */
  notice?: string | null;
  onMove: (move: TableMove) => void;
}

function statusLine(
  table: GameTable,
  viewerMember: string,
  memberNames: ReadonlyMap<string, string>,
  showResult: boolean
): string {
  const hand = table.hand;
  if (!hand) {
    return showResult && table.lastHand
      ? `Hand ${table.lastHand.handNumber} is over`
      : 'Between hands: any seated player can deal';
  }
  if (!hand.activeMemberId) return 'The hand is settling';
  if (hand.activeMemberId === viewerMember) return 'Your turn';
  return `${resolveName(memberNames as Map<string, string>, hand.activeMemberId, viewerMember)}'s turn`;
}

/** The dice picker. Keyed by the roll so a new roll starts with nothing picked. */
function Picker({
  table,
  viewerMember,
  memberNames,
  busy,
  behind = false,
  onMove,
  turning,
  turnBusy,
  onTurnStart,
  onTurnCancel,
  onTurnChoose,
  turnAllowed,
  holding,
  onTurnDone,
}: Pick<
  TablePanelProps,
  'table' | 'viewerMember' | 'memberNames' | 'busy' | 'behind' | 'onMove'
> & {
  turning: number | null;
  turnBusy: boolean;
  onTurnStart: (index: number) => void;
  onTurnCancel: () => void;
  onTurnChoose: (face: number) => void;
  turnAllowed: boolean;
  holding: boolean;
  onTurnDone: () => void;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const controls = tableControls(table, viewerMember, selected, behind);
  const toggle = (index: number) =>
    setSelected((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  return (
    <>
      <TableDice
        table={table}
        viewerMember={viewerMember}
        memberNames={memberNames}
        selected={selected}
        onToggle={toggle}
        canTurn={turnAllowed && controls.turn !== null}
        turning={turning}
        turnBusy={turnBusy}
        onTurnStart={onTurnStart}
        onTurnCancel={onTurnCancel}
        onTurnChoose={onTurnChoose}
        holding={holding}
        onTurnDone={onTurnDone}
      />
      <TableControls
        controls={controls}
        busy={busy}
        selectedCount={selected.length}
        onDeal={() => onMove({ case: 'deal', value: {} })}
        onRoll={() => onMove({ case: 'roll', value: {} })}
        onWatch={() => onMove({ case: 'watch', value: {} })}
        onKeep={() =>
          onMove({
            case: 'keep',
            value: { picks: [...selected].sort((a, b) => a - b) },
          })
        }
        onSitOut={() =>
          onMove({ case: 'sitOut', value: { out: controls.sitOut.out } })
        }
        onLeave={() => onMove({ case: 'leave', value: {} })}
      />
    </>
  );
}

/**
 * The table the viewer sits at. It renders the latest table the server sent
 * and offers the moves it will accept; it computes nothing.
 */
export function TablePanel({
  table: rawTable,
  viewerMember,
  memberNames,
  walletCopper,
  playing,
  busy,
  behind = false,
  pastHands,
  rollAck = null,
  onShow,
  onShowFailed,
  onShowSettled,
  onTurn,
  onTurnFailed,
  onTurnSettled,
  caughtUp,
  notice,
  onMove,
}: TablePanelProps) {
  // My own watching and turned flags stay for the hand: a public step's table
  // carries them for no one.
  const table = useOwnSeatFlags(rawTable, viewerMember);
  const privateLines = usePrivateLines(
    playing,
    rawTable,
    viewerMember,
    (id) => memberNames.get(id) ?? id,
    caughtUp
  );
  // A face picker open on one of my dice holds the auto-Show.
  // My seat says turned once my TURNED step has arrived, even when the Turn's
  // own answer timed out: its failure notice no longer holds.
  const turnedNow = !!table.hand?.seats.find((s) => s.memberId === viewerMember)
    ?.turned;
  useEffect(() => {
    if (turnedNow) onTurnSettled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnedNow]);
  const cupKey = myCupKey(table, viewerMember);
  const picker = useTurnPicker({
    cupKey,
    deadlineMs: turnDeadlineMs(table.game?.rollBeatSeconds ?? 0),
    turn: onTurn ?? (async () => {}),
    onFail: onTurnFailed ?? (() => {}),
  });
  const turning = picker.turning;
  const turnAllowed = !!onTurn;
  // After a turn the cup stays down for another while I may still turn.
  const mayTurnMore =
    tableControls(table, viewerMember, [], behind).turn !== null;
  const holding = picker.holding && mayTurnMore;
  const turnsLeft = table.hand?.seats.find(
    (s) => s.memberId === viewerMember
  )?.turnsLeft;
  useCupShow({
    table,
    viewerMember,
    behind,
    hold: picker.turning !== null || holding,
    rollAck: onShow ? rollAck : 'pending',
    send: onShow ?? (async () => {}),
    onFail: onShowFailed ?? (() => {}),
    onSettled: onShowSettled,
  });
  const hand = table.hand;
  const game = table.game;
  const rolled =
    hand?.seats.find((s) => s.memberId === hand.activeMemberId)?.rolled ?? [];
  const pickerKey = `${hand?.activeMemberId}|${rolled.join(',')}`;

  const headline = game ? `${table.name} · ${game.name}` : table.name;
  const money = [
    `Stake ${formatMoney(table.stakeCopper)} a hand`,
    hand
      ? `Pot ${formatMoney(hand.potCopper)}`
      : table.carryCopper > 0
        ? `Carried to the next pot ${formatMoney(table.carryCopper)}`
        : null,
    `Hands played ${table.handsPlayed}`,
  ].filter((part): part is string => part !== null);
  const legend = game
    ? `Scores ${game.faceScores.map((score, i) => `${i + 1}→${score}`).join(' ')} · ${game.lowWins ? 'lowest total wins' : 'highest total wins'}`
    : null;

  // The result waits for the last queued step to play.
  const showResult = !hand && !!table.lastHand && !behind;
  const line = playing
    ? tableStepLine(playing, (id) => memberNames.get(id) ?? id, {
        viewer: viewerMember,
      })
    : null;

  return (
    <section
      className={`equip-popover hud-skin ${styles.panel}`}
      role="region"
      aria-label={`Table: ${table.name}`}
      data-testid="table-panel"
    >
      <div className="equip-popover-header">{headline}</div>
      <div className={`equip-popover-body ${styles.body}`}>
        <div className={styles.money}>{money.join(' · ')}</div>
        {legend && <div className={styles.legend}>{legend}</div>}
        <div className={styles.status} data-testid="table-status">
          {statusLine(table, viewerMember, memberNames, showResult)}
        </div>
        {showResult && table.lastHand && (
          <TableResult
            result={table.lastHand}
            viewerMember={viewerMember}
            memberNames={memberNames}
            sides={game?.sides ?? 0}
          />
        )}
        <TableSeats
          table={table}
          viewerMember={viewerMember}
          memberNames={memberNames}
          walletCopper={walletCopper}
        />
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
        {notice && (
          <div className={styles.hint} role="alert" data-testid="table-notice">
            {notice}
          </div>
        )}
        {turnsLeft !== undefined && (
          <div className={styles.hint} data-testid="table-turns-left">
            Turns left this hand: {turnsLeft}
          </div>
        )}
        <Picker
          key={pickerKey}
          table={table}
          viewerMember={viewerMember}
          memberNames={memberNames}
          busy={busy || behind}
          behind={behind}
          onMove={onMove}
          turning={turning}
          turnBusy={picker.busy}
          turnAllowed={turnAllowed}
          holding={holding}
          onTurnDone={picker.done}
          onTurnStart={picker.start}
          onTurnCancel={picker.cancel}
          onTurnChoose={picker.choose}
        />
        {privateLines.length > 0 && (
          <div className={styles.hint} data-testid="table-private">
            <div className={styles.diceHeading}>Yours alone this hand</div>
            <ul>
              {privateLines.map((l, i) => (
                <li key={i}>
                  {l.headline}
                  {l.detail ? ` · ${l.detail}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        {pastHands && (
          <TableHands
            tableId={table.id}
            source={pastHands}
            viewerMember={viewerMember}
            memberNames={memberNames}
            sides={game?.sides ?? 0}
            playing={playing}
            behind={behind}
          />
        )}
      </div>
    </section>
  );
}
