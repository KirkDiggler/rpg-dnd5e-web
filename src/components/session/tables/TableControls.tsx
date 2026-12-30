import { wordFor, type GameWords } from './gameWords';
import styles from './TablePanel.module.css';
import type { TableControlState } from './tableState';

export interface TableControlsProps {
  controls: TableControlState;
  busy: boolean;
  selectedCount: number;
  /** A keep is waiting for the cup to lift. */
  keepQueued?: boolean;
  hideKeep?: boolean;
  /** The game lists dice: Roll and Keep are drawn only then. */
  dice: boolean;
  /** The game's own names (`TableGame.words`); absent draws today's words. */
  words?: GameWords;
  /** My seat is marked to watch the next hand: the mark takes the Watch button's place. */
  watchingNext?: boolean;
  onDeal: () => void;
  onRoll: () => void;
  onKeep: () => void;
  onWatch: () => void;
  onSitOut: () => void;
  onLeave: () => void;
  /** Sends one of the game's own moves by the name it was offered under. */
  onPlay?: (move: string) => void;
}

/** The moves the server will accept from this player now. */
export function TableControls({
  controls,
  busy,
  selectedCount,
  keepQueued = false,
  hideKeep = false,
  dice,
  words,
  watchingNext = false,
  onDeal,
  onRoll,
  onKeep,
  onWatch,
  onSitOut,
  onLeave,
  onPlay,
}: TableControlsProps) {
  return (
    <div className={styles.controls}>
      <button
        type="button"
        className="verb-btn"
        disabled={busy || !controls.deal}
        onClick={onDeal}
      >
        {controls.dealLabel}
      </button>
      {dice && (
        <button
          type="button"
          className="verb-btn"
          disabled={busy || !controls.roll}
          onClick={onRoll}
        >
          Roll
        </button>
      )}
      {dice && !hideKeep && (
        <button
          type="button"
          className="verb-btn"
          disabled={
            busy || !(controls.keep || controls.keepQueue || keepQueued)
          }
          data-selected={selectedCount}
          onClick={onKeep}
        >
          {/* Placeholder words. */}
          {keepQueued ? 'Keeping when the cup lifts…' : 'Keep'}
        </button>
      )}
      {watchingNext && (
        <span className={styles.badge} data-testid="table-watching-next">
          {/* Placeholder words. */}
          Watching the next {wordFor(words, 'hand', 'one', 'hand')}
        </span>
      )}
      {controls.watch && !watchingNext && (
        <button
          type="button"
          className="verb-btn"
          disabled={busy}
          onClick={onWatch}
        >
          Watch
        </button>
      )}
      {controls.sitOut && (
        <button
          type="button"
          className="verb-btn"
          disabled={busy}
          onClick={onSitOut}
        >
          {controls.sitOut.label}
        </button>
      )}
      {controls.plays?.map((move, i) => (
        <button
          key={`${i}:${move}`}
          type="button"
          className="verb-btn"
          data-testid="table-play"
          disabled={busy}
          onClick={() => onPlay?.(move)}
        >
          {move}
        </button>
      ))}
      {controls.leave && (
        <button
          type="button"
          className="verb-btn"
          disabled={busy}
          onClick={onLeave}
        >
          Leave
        </button>
      )}
      {controls.dealNote && (
        <div className={styles.hint} data-testid="table-deal-note">
          {controls.dealNote}
        </div>
      )}
    </div>
  );
}
