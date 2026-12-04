import type { GameTable } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { resolveName } from '../participantNames';
import { DieFace } from './DieFace';
import styles from './TablePanel.module.css';

export interface TableDiceProps {
  table: GameTable;
  viewerMember: string;
  memberNames: ReadonlyMap<string, string>;
  selected: readonly number[];
  onToggle: (index: number) => void;
  /** My dice can be turned: the table allows it, I am under my cup and have not turned. */
  canTurn?: boolean;
  /** The die whose face picker is open, if any. */
  turning?: number | null;
  turnBusy?: boolean;
  onTurnStart?: (index: number) => void;
  onTurnCancel?: () => void;
  onTurnChoose?: (face: number) => void;
  /** I have turned a die and may turn another: the Show waits until I am done. */
  holding?: boolean;
  onTurnDone?: () => void;
}

/** The dice showing for the active seat. Only the viewer's own can be picked. */
export function TableDice({
  table,
  viewerMember,
  memberNames,
  selected,
  onToggle,
  canTurn = false,
  turning = null,
  turnBusy = false,
  onTurnStart,
  onTurnCancel,
  onTurnChoose,
  holding = false,
  onTurnDone,
}: TableDiceProps) {
  const hand = table.hand;
  if (!hand || !hand.activeMemberId) return null;
  const mine = hand.activeMemberId === viewerMember;
  const name = resolveName(
    memberNames as Map<string, string>,
    hand.activeMemberId,
    viewerMember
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
  const heading = mine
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
                selected={mine && !underCup ? selected.includes(i) : undefined}
                onToggle={mine && !underCup ? () => onToggle(i) : undefined}
              />
              {mine && underCup && canTurn && (
                <button
                  type="button"
                  className="verb-btn"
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
        underCup &&
        canTurn &&
        turning !== null &&
        rolled[turning] !== undefined && (
          <div className={styles.hint} data-testid="turn-picker">
            <div>
              Turn die {turning + 1} (a {rolled[turning]}) to:
            </div>
            {Array.from({ length: sides }, (_, f) => f + 1)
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
      {mine && underCup && canTurn && holding && turning === null && (
        <div className={styles.hint} data-testid="turn-more">
          <div>Turn another die, or finish.</div>
          <button
            type="button"
            className="verb-btn"
            onClick={() => onTurnDone?.()}
          >
            Done turning
          </button>
        </div>
      )}
      {mine && showing && !underCup && (
        <div className={styles.hint}>
          Pick the dice you keep (at least {table.game?.keepAtLeast})
        </div>
      )}
    </div>
  );
}
