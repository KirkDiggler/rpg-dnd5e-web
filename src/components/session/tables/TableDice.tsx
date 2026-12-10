import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { resolveName } from '../participantNames';
import { DieFace } from './DieFace';
import { gameListsDice } from './gameListsDice';
import styles from './TablePanel.module.css';

export interface TableDiceProps {
  table: GameTable;
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  selected: readonly number[];
  onToggle: (index: number) => void;
  /** My dice can be turned: the table allows it, I am under my cup and have not turned. */
  canTurn?: boolean;
  /**
   * From the server's offer: only these dice (indexes from 0) can be turned,
   * to only these faces (positions from 1), and `turnName` is the cheat's own
   * name. Absent: any die, any face the game has.
   */
  turnPieces?: readonly number[];
  turnFaces?: readonly number[];
  turnName?: string;
  /** The fewest dice a keep takes, as the hint says it; absent says no count. */
  keepAtLeast?: number;
  /** The die whose face picker is open, if any. */
  turning?: number | null;
  turnBusy?: boolean;
  onTurnStart?: (index: number) => void;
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
  onToggle,
  canTurn = false,
  turnPieces,
  turnFaces,
  turnName,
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
  const rolled =
    hand.seats.find((s) => s.memberId === hand.activeMemberId)?.rolled ?? [];
  const underCup =
    hand.seats.find((s) => s.memberId === hand.activeMemberId)?.underCup ??
    false;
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
  return (
    <div className={styles.dice} data-testid="table-dice">
      {heading && <div className={styles.diceHeading}>{heading}</div>}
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
                (turnPieces === undefined || turnPieces.includes(i)) && (
                  <button
                    type="button"
                    className="verb-btn"
                    title={turnName}
                    aria-label={`Turn die ${i + 1}`}
                    disabled={turnBusy || (turning !== null && turning !== i)}
                    onClick={() => onTurnStart?.(i)}
                  >
                    Turn
                  </button>
                )}
            </span>
          ))}
        </div>
      )}
      {mine &&
        !readOnly &&
        underCup &&
        canTurn &&
        turning !== null &&
        (turnPieces === undefined || turnPieces.includes(turning)) &&
        rolled[turning] !== undefined && (
          <div className={styles.hint} data-testid="turn-picker">
            <div>
              Turn die {turning + 1} (a {rolled[turning]}) to:
            </div>
            {(turnFaces
              ? [...turnFaces]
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
