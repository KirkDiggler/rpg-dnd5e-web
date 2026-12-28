import type { UseTableHandsResult } from '@/api/useTableHands';
import type { TableMove } from '@/api/useTableMove';
import { LiveDiceDrawer } from '@/components/ui/dice/LiveDiceDrawer';
import { supportedPool } from '@/components/ui/dice/playground/poolLimits';
import { RollHistoryContext } from '@/components/ui/dice/RollHistoryContext';
import type { TableStepAct } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  TableMoveSend,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ShowRing } from './CupControls';
import { gameListsDice } from './gameListsDice';
import { wordFor } from './gameWords';
import { HandHistory } from './HandHistory';
import { handKey, useOwnSeatFlags, usePrivateLines } from './ownSeat';
import { TableControls } from './TableControls';
import { TableDice } from './TableDice';
import { TableHands } from './TableHands';
import { isOffered, showPlan, type ViewerAnswer } from './tableOffers';
import styles from './TablePanel.module.css';
import { TableRollWorking } from './TableRollWorking';
import { tableControls } from './tableState';
import { tableStepLine } from './tableStepLine';
import { TableView } from './TableView';
import skin from './TavernTable.module.css';
import { myCupKey, useCupShow, type RollAck } from './useCupShow';
import { usePlayOn } from './usePlayOn';
import { useTableChecks } from './useTableChecks';
import { turnDeadlineMs, useTurnPicker } from './useTurnPicker';

export interface TablePanelProps {
  tavern?: boolean;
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
  /**
   * What the server last said about this table to me: my offers (the moves it
   * will accept, the whole truth when present) and its clock. With no offers
   * the controls are worked out from the table alone, as before.
   */
  answer?: ViewerAnswer;
  /** Sends Show. Timed cups with viewer offers wait for the roller. */
  onShow?: (options: { timeoutMs: number }) => Promise<void>;
  /** A Show that failed for a reason other than being early. */
  onShowFailed?: (error: unknown) => void;
  /** A Show settled; its failure notice, if any, can go. */
  onShowSettled?: () => void;
  /** Sends the nudge when a guard's wait has ended; the panel sends it only while `play_on` is offered. */
  onPlayOn?: (options: { timeoutMs: number }) => Promise<void>;
  onPlayOnFailed?: (error: unknown) => void;
  onPlayOnSettled?: () => void;
  /** Turns a die under my cup; it reports its own refusal and never rejects. */
  onTurn?: (
    index: number,
    face: number,
    options: { timeoutMs: number; move?: string }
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

/** The dice the server's offers let me turn, or undefined when it sent no offers. */
function offersTurnPieces(
  table: GameTable,
  member: string,
  answer: ViewerAnswer | undefined,
  move: string
): readonly number[] | undefined {
  if (!answer?.offers) return undefined;
  const turns =
    tableControls(table, member, [], false, answer.offers).turns ?? [];
  return turns.find((o) => (o.move ?? '') === move)?.pieces ?? [];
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
  turningMove,
  turnBusy,
  onTurnStart,
  onTurnCancel,
  onTurnChoose,
  turnAllowed,
  onKeepQueued,
  manualCup,
  tavern,
  showControl,
  compact,
  onCompact,
  answer,
}: Pick<
  TablePanelProps,
  | 'table'
  | 'viewerMember'
  | 'memberNames'
  | 'busy'
  | 'behind'
  | 'onMove'
  | 'answer'
> & {
  /** Told whether a keep is queued under my cup (it ends the grace). */
  onKeepQueued: (queued: boolean) => void;
  manualCup: boolean;
  tavern: boolean;
  showControl: ReactNode;
  compact: boolean;
  onCompact: (compact: boolean) => void;
  turning: number | null;
  turningMove: string;
  turnBusy: boolean;
  onTurnStart: (index: number, move?: string) => void;
  onTurnCancel: () => void;
  onTurnChoose: (face: number) => void;
  turnAllowed: boolean;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const controls = tableControls(
    table,
    viewerMember,
    selected,
    behind,
    answer?.offers
  );
  const cupDown =
    table.hand?.seats.find((s) => s.memberId === viewerMember)?.underCup ??
    false;
  const [keepQueued, setKeepQueued] = useState(false);
  // The cup lifted with a keep queued. With no offers it goes now with the dice
  // picked now, or nothing when no keep is on offer with them (as before). With
  // offers it goes only when the server lists the keep: the queue waits for the
  // answer that says so, and is dropped when a newer answer than the one the cup
  // lifted under does not list it. A queued keep never decides it is legal.
  const liftedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!keepQueued || cupDown || manualCup) {
      liftedAt.current = null;
      return;
    }
    const send = () => {
      setKeepQueued(false);
      onMove({
        case: 'keep',
        value: { picks: [...selected].sort((a, b) => a - b) },
      });
    };
    if (controls.keep) return send();
    if (!controls.offered) return setKeepQueued(false);
    const seq = answer?.seq ?? 0;
    if (liftedAt.current === null) liftedAt.current = seq;
    else if (seq > liftedAt.current) setKeepQueued(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepQueued, cupDown, controls.keep, answer?.seq, manualCup]);
  // The panel needs to know a keep is waiting: it ends the grace after a turn.
  useEffect(() => {
    onKeepQueued(keepQueued);
    return () => onKeepQueued(false);
  }, [keepQueued, onKeepQueued]);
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
        manualCup={manualCup}
        showControl={showControl}
        tavern={tavern}
        showResult={!behind}
        tray={{
          compact,
          onCompact,
          canPick:
            !busy &&
            !turnBusy &&
            !manualCup &&
            (cupDown ||
              !answer?.offers ||
              isOffered(answer.offers, TableMoveSend.KEEP)),
        }}
        canTurn={turnAllowed && controls.turn !== null && (!manualCup || !busy)}
        turnOffers={controls.turns}
        turningMove={turningMove}
        keepAtLeast={
          controls.offered ? controls.keepAtLeast : table.game?.keepAtLeast
        }
        turning={turning}
        turnBusy={turnBusy}
        onTurnStart={onTurnStart}
        onTurnCancel={onTurnCancel}
        onTurnChoose={onTurnChoose}
      />
      <TableControls
        controls={controls}
        busy={busy}
        selectedCount={selected.length}
        onDeal={() => onMove({ case: 'deal', value: {} })}
        onRoll={() => onMove({ case: 'roll', value: {} })}
        onWatch={() => onMove({ case: 'watch', value: {} })}
        keepQueued={keepQueued}
        hideKeep={manualCup}
        dice={gameListsDice(table.game)}
        words={table.game?.words}
        watchingNext={answer?.watchingNext}
        onKeep={() => {
          if (manualCup) return;
          const keep: TableMove = {
            case: 'keep',
            value: { picks: [...selected].sort((a, b) => a - b) },
          };
          // Under my own cup the keep is queued, never sent early: the beat's
          // own Show lifts the cup, and the keep goes then with what is picked
          // at that moment. Pressed again, it is cancelled, whatever the cup
          // says. A keep goes directly only when the controls say it may (with
          // offers: listed, with the picks the offer asks for).
          if (keepQueued) {
            setKeepQueued(false);
            return;
          }
          if (cupDown) {
            setKeepQueued(true);
            return;
          }
          if (!controls.keep) return;
          onMove(keep);
        }}
        onSitOut={() => {
          if (controls.sitOut) {
            onMove({ case: 'sitOut', value: { out: controls.sitOut.out } });
          }
        }}
        onLeave={() => onMove({ case: 'leave', value: {} })}
        onPlay={(move) => onMove({ case: 'play', value: { move } })}
      />
    </>
  );
}

/**
 * The table the viewer sits at. It renders the latest table the server sent
 * and offers the moves it will accept; it computes nothing.
 */
export function TablePanel(props: TablePanelProps) {
  return (
    <SeatedPanel
      key={JSON.stringify([props.table.id, props.viewerMember])}
      {...props}
    />
  );
}
const checkHistory = { links: new Map<string, () => void>() };
const noOpenChecks = new Set<string>();
function SeatedPanel({
  tavern = false,
  table: rawTable,
  viewerMember,
  memberNames,
  walletCopper,
  playing,
  busy,
  behind = false,
  pastHands,
  rollAck = null,
  answer,
  onShow,
  onShowFailed,
  onShowSettled,
  onPlayOn,
  onPlayOnFailed,
  onPlayOnSettled,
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
  const allPrivateLines = usePrivateLines(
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
  const beat = (table.game?.rollBeatSeconds ?? 0) * 1000;
  const manualCup = !!(cupKey && beat > 0 && onShow && answer?.offers);
  const [requested, setRequested] = useState<string | null>(null);
  const requestKey = manualCup
    ? JSON.stringify([table.id, viewerMember, cupKey])
    : null;
  const showing = manualCup && requested === requestKey;
  const plan = showPlan(answer);
  useEffect(() => {
    if (!requestKey || plan.kind === 'none') setRequested(null);
  }, [requestKey, plan.kind]);
  const readyAt =
    plan.kind === 'due'
      ? plan.at
      : rollAck && rollAck !== 'pending'
        ? rollAck.at + beat
        : 0;
  const picker = useTurnPicker({
    cupKey,
    deadlineMs: turnDeadlineMs(table.game?.rollBeatSeconds ?? 0),
    turn: onTurn ?? (async () => {}),
    onFail: onTurnFailed ?? (() => {}),
  });
  const turning = picker.turning;
  // A newer offer that drops the die the picker is open on closes it.
  const offeredPieces = offersTurnPieces(
    table,
    viewerMember,
    answer,
    picker.turningMove
  );
  useEffect(() => {
    if (
      turning !== null &&
      offeredPieces !== undefined &&
      !offeredPieces.includes(turning)
    ) {
      picker.cancel();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turning, offeredPieces]);
  const turnAllowed = !!onTurn;
  // After a turn lands the cup waits a grace of one beat from its answer, so
  // another die can be turned unhurried. A keep queued under the cup ends the
  // grace (the Show then goes at the original beat end, at once when passed),
  // and so does the last turn allowed: nothing is left to wait for.
  const [keepWaiting, setKeepWaiting] = useState(false);
  const [compact, setCompact] = useState(false);
  const offeredTurns = tableControls(
    table,
    viewerMember,
    [],
    behind,
    answer?.offers
  );
  const offeredTurn = offeredTurns.turn;
  const mayTurnMore = offeredTurn !== null;
  // The count is about the cup I am holding: shown only while my own roll is
  // under it and a turn cheat is written (the conditions Turn is offered
  // under, less the count). After my Show, or on another seat's turn, none.
  const mySeat = table.hand?.seats.find((s) => s.memberId === viewerMember);
  // With offers and a turn on offer the count is the offer's `uses_left` (absent:
  // no limit, no count); with none on offer it is as it was, from my own seat.
  const turnsLeft =
    // With offers present the count is only an offered turn's `uses_left`.
    answer?.offers
      ? offeredTurn?.usesLeft
      : mySeat?.underCup &&
          mySeat.rolled.length > 0 &&
          table.cheats.some((c) => c.kind === 'turn')
        ? mySeat.turnsLeft
        : undefined;
  useCupShow({
    table,
    viewerMember,
    behind,
    hold:
      picker.turning !== null ||
      (manualCup && (!showing || busy || picker.busy)),
    restartAt:
      !manualCup && mayTurnMore && !keepWaiting ? picker.restartAt : null,
    rollAck: onShow ? rollAck : 'pending',
    answer,
    send: onShow ?? (async () => {}),
    onFail: onShowFailed ?? (() => {}),
    onSettled: onShowSettled,
  });
  usePlayOn({
    answer: onPlayOn ? answer : undefined,
    send: onPlayOn ?? (async () => {}),
    onFail: onPlayOnFailed ?? (() => {}),
    onSettled: onPlayOnSettled,
  });
  const hand = table.hand;
  const rollSeat = hand?.seats.find((s) => s.memberId === hand.activeMemberId);
  // The picks and a queued keep belong to ONE roll, told by what identifies
  // it (hand, seat, dice already kept, how many are in it) and never by its
  // faces: a turn changes a face under my picks and must not clear them. A new
  // roll or a new hand is a new key and starts with nothing picked.
  const pickerKey = `${table.handsPlayed}|${hand?.activeMemberId}|${(rollSeat?.kept ?? []).join(',')}|${rollSeat?.rolled.length ?? 0}`;

  // The result waits for the last queued step to play.
  const showResult = !hand && !!table.lastHand && !behind;
  const line = playing
    ? tableStepLine(playing, (id) => memberNames.get(id) ?? id, {
        viewer: viewerMember,
      })
    : null;
  const game = table.game;
  // The game's own word for its hand (`TableGame.words`), or today's.
  const handWord = wordFor(game?.words, 'hand', 'one', 'hand');

  const felt =
    tavern &&
    table.seats.length <= 8 &&
    !!game &&
    !!supportedPool(game.sides, game.dice);
  const handId = handKey(table);
  const checks = useTableChecks(
    felt ? handId : null,
    viewerMember,
    memberNames,
    playing,
    caughtUp
  );
  const privateLines = allPrivateLines.filter(
    (l) => !l.roll || !checks.pending.has(l.roll)
  );
  return (
    <TableView
      tavern={
        felt
          ? {
              compact,
              toggle: () => setCompact(!compact),
              history: (
                <aside className={skin.sidebar}>
                  <div className={skin.checks}>
                    <RollHistoryContext.Provider value={checkHistory}>
                      <LiveDiceDrawer
                        key={checks.scope}
                        inline
                        active={checks.active}
                        openExperienceIds={noOpenChecks}
                      />
                    </RollHistoryContext.Provider>
                  </div>
                  <HandHistory
                    key={JSON.stringify([viewerMember, handId])}
                    hand={handId}
                    playing={playing}
                    caughtUp={caughtUp}
                    names={memberNames}
                    sides={game.sides}
                    label={`${wordFor(game.words, 'hand', 'one', 'Hand', true)} history`}
                  />
                </aside>
              ),
            }
          : undefined
      }
      table={table}
      viewerMember={viewerMember}
      memberNames={memberNames}
      walletCopper={walletCopper}
      showResult={showResult}
      line={line?.roll && checks.pending.has(line.roll) ? null : line}
    >
      {notice && (
        <div className={styles.hint} role="alert" data-testid="table-notice">
          {notice}
        </div>
      )}
      {answer?.offers && (offeredTurns.turns?.length ?? 0) > 1
        ? // Two or more face-turning offers: each keeps its own count, so a
          // table-wide total is not drawn.
          (offeredTurns.turns ?? [])
            .filter((o) => o.usesLeft !== undefined)
            .map((o) => (
              <div
                key={o.move}
                className={styles.hint}
                data-testid={`table-turns-left-${o.move}`}
              >
                {o.move}: Turns left this {handWord}: {o.usesLeft}
              </div>
            ))
        : turnsLeft !== undefined && (
            <div className={styles.hint} data-testid="table-turns-left">
              {/* Placeholder wording (the lead's): "No turns left this hand". */}
              {turnsLeft <= 0
                ? `No turns left this ${handWord}`
                : `Turns left this ${handWord}: ${turnsLeft}`}
            </div>
          )}
      <Picker
        key={pickerKey}
        tavern={felt}
        showControl={
          manualCup &&
          plan.kind !== 'none' && (
            <ShowRing
              key={`${requestKey}|${readyAt}`}
              readyAt={readyAt}
              beat={beat}
              disabled={
                behind ||
                busy ||
                showing ||
                picker.busy ||
                rollAck === 'pending'
              }
              onShow={() => {
                picker.cancel();
                setRequested(requestKey);
              }}
            />
          )
        }
        manualCup={manualCup}
        table={table}
        viewerMember={viewerMember}
        memberNames={memberNames}
        busy={busy || behind || showing}
        behind={behind}
        onMove={onMove}
        turning={turning}
        turningMove={picker.turningMove}
        turnBusy={picker.busy}
        turnAllowed={turnAllowed}
        onKeepQueued={setKeepWaiting}
        compact={compact}
        onCompact={setCompact}
        answer={answer}
        onTurnStart={picker.start}
        onTurnCancel={picker.cancel}
        onTurnChoose={picker.choose}
      />
      {privateLines.length > 0 && (
        <div className={styles.hint} data-testid="table-private">
          <div className={styles.diceHeading}>Yours alone this {handWord}</div>
          <ul>
            {privateLines.map((l, i) => (
              <li key={i}>
                {l.headline}
                {l.detail ? ` · ${l.detail}` : ''}
                <TableRollWorking roll={l.roll} formula={l.formula} />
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
          dice={gameListsDice(game)}
          words={game?.words}
          playing={playing}
          behind={behind}
        />
      )}
    </TableView>
  );
}
