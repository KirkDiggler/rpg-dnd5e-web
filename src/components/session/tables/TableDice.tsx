import { ErrorBoundary } from '@/components/ui/Feedback/ErrorBoundary';
import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { lazy, Suspense } from 'react';
import { resolveName } from '../participantNames';
import { DieFace } from './DieFace';
import { gameListsDice } from './gameListsDice';
import styles from './TablePanel.module.css';
import type { TurnOfferView } from './tableState';

const LiveTableTray = lazy(() => import('./LiveTableTray'));

export interface TableDiceProps {
  tray?: {
    compact: boolean;
    onCompact: (compact: boolean) => void;
    canPick: boolean;
  };
  table: GameTable;
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  selected: readonly number[];
  onToggle: (index: number) => void;
  /** My dice can be turned: the table allows it, I am under my cup and have not turned. */
  canTurn?: boolean;
  /**
   * The face-turning offers, one control each: each names the cheat (`move`),
   * and lists the dice (indexes from 0) and faces (positions from 1) it may
   * turn. Absent pieces or faces: any die, any face the game has.
   */
  turnOffers?: readonly TurnOfferView[];
  /** The move name of the offer the open picker belongs to ('' when unnamed). */
  turningMove?: string;
  /** The fewest dice a keep takes, as the hint says it; absent says no count. */
  keepAtLeast?: number;
  /** The die whose face picker is open, if any. */
  turning?: number | null;
  turnBusy?: boolean;
  onTurnStart?: (index: number, move?: string) => void;
  onTurnCancel?: () => void;
  onTurnChoose?: (face: number) => void;
  /**
   * The author's drawing: third-person words, nothing to press or pick, and
   * `seenBy` is whose eyes the table is drawn through (never "you").
   */
  readOnly?: boolean;
  seenBy?: string;
}

/** The dice showing for the active seat. Only the viewer's own can be picked. */
export function TableDice({
  table,
  viewerMember,
  memberNames,
  selected,
  tray,
  onToggle,
  canTurn = false,
  turnOffers = [],
  turningMove = '',
  keepAtLeast,
  turning = null,
  turnBusy = false,
  onTurnStart,
  onTurnCancel,
  onTurnChoose,
  readOnly = false,
  seenBy,
}: TableDiceProps) {
  const hand = table.hand;
  if (!gameListsDice(table.game)) return null;
  if (!hand || !hand.activeMemberId) return null;
  // In the author's drawing the eyes are `seenBy`, and nobody is "you": what
  // the eyes see is drawn, and nothing can be pressed.
  const eyes = readOnly ? (seenBy ?? '') : viewerMember;
  const mine = hand.activeMemberId === eyes;
  const name = resolveName(
    memberNames as Map<string, string>,
    hand.activeMemberId,
    readOnly ? '' : viewerMember
  );
  const seat = hand.seats.find((s) => s.memberId === hand.activeMemberId);
  const rolled = seat?.rolled ?? [];
  const underCup = seat?.underCup ?? false;
  // Another seat's roll under the cup is never drawn, whatever arrives.
  const showing = rolled.length > 0 && !(underCup && !mine);
  // One line per moment: what another seat did is the step line's to say
  // (rolled under the cup, shows ...), so the dice area names only a wait.
  const heading = readOnly
    ? mine
      ? underCup
        ? `${name}'s roll is under the cup. The table has not seen it yet.`
        : showing
          ? `${name}'s roll`
          : null
      : showing || underCup
        ? null
        : `Waiting for ${name} to roll`
    : mine
      ? underCup
        ? 'Your roll is under the cup. The table has not seen it yet.'
        : showing
          ? 'Your roll'
          : 'Roll your dice'
      : showing || underCup
        ? null
        : `Waiting for ${name} to roll`;
  const sides = table.game?.sides ?? 0;
  // The offer the open picker belongs to, by its move's name.
  const activeOffer = turnOffers.find((o) => (o.move ?? '') === turningMove);
  return (
    <div className={styles.dice} data-testid="table-dice">
      {heading && <div className={styles.diceHeading}>{heading}</div>}
      {/* Never give private faces to the renderer. A turn changes a face in
          place, not a fresh throw: keep the existing face picker for it. */}
      {tray &&
        !readOnly &&
        seat &&
        !seat.turned &&
        (showing || (!underCup && seat.kept.length > 0)) &&
        typeof WebGL2RenderingContext !== 'undefined' && (
          <ErrorBoundary
            fallback={<span>3D unavailable — use the dice below.</span>}
          >
            <Suspense fallback={null}>
              <LiveTableTray
                key={`${sides}:${rolled.join(',')}`}
                sides={sides}
                count={table.game?.dice ?? 0}
                rolled={rolled}
                kept={seat.kept}
                compact={tray.compact}
                onCompact={tray.onCompact}
                selection={
                  mine && tray.canPick
                    ? { picked: selected, toggle: onToggle }
                    : undefined
                }
              />
            </Suspense>
          </ErrorBoundary>
        )}
      {showing && (
        <div className={styles.diceRow}>
          {rolled.map((face, i) => (
            <span key={i} className={styles.dieSlot}>
              <DieFace
                face={face}
                sides={sides}
                size="large"
                selected={mine && !readOnly ? selected.includes(i) : undefined}
                onToggle={mine && !readOnly ? () => onToggle(i) : undefined}
              />
              {mine &&
                underCup &&
                canTurn &&
                !readOnly &&
                turnOffers
                  .filter((o) => o.pieces === undefined || o.pieces.includes(i))
                  .map((o) => {
                    const move = o.move ?? '';
                    return (
                      <button
                        key={move}
                        type="button"
                        className="verb-btn"
                        title={o.move}
                        aria-label={
                          turnOffers.length > 1 && move
                            ? `Turn die ${i + 1} (${move})`
                            : `Turn die ${i + 1}`
                        }
                        disabled={
                          turnBusy ||
                          (turning !== null &&
                            !(turning === i && turningMove === move))
                        }
                        onClick={() => onTurnStart?.(i, move)}
                      >
                        {move || 'Turn'}
                      </button>
                    );
                  })}
            </span>
          ))}
        </div>
      )}
      {mine &&
        !readOnly &&
        underCup &&
        canTurn &&
        turning !== null &&
        activeOffer !== undefined &&
        (activeOffer.pieces === undefined ||
          activeOffer.pieces.includes(turning)) &&
        rolled[turning] !== undefined && (
          <div className={styles.hint} data-testid="turn-picker">
            <div>
              Turn die {turning + 1} (a {rolled[turning]}) to:
            </div>
            {(activeOffer.faces
              ? [...activeOffer.faces]
              : Array.from({ length: sides }, (_, f) => f + 1)
            )
              .filter((f) => f !== rolled[turning])
              .map((f) => (
                <button
                  key={f}
                  type="button"
                  className="verb-btn"
                  aria-label={`Turn to ${f}`}
                  disabled={turnBusy}
                  onClick={() => onTurnChoose?.(f)}
                >
                  {f}
                </button>
              ))}
            <button
              type="button"
              className="verb-btn"
              disabled={turnBusy}
              onClick={() => onTurnCancel?.()}
            >
              Cancel
            </button>
          </div>
        )}
      {mine && !readOnly && showing && (
        <div className={styles.hint}>
          {keepAtLeast
            ? `Pick the dice you keep (at least ${keepAtLeast})`
            : 'Pick the dice you keep'}
        </div>
      )}
    </div>
  );
}
