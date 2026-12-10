import styles from './TablePanel.module.css';
import type { TableControlState } from './tableState';

export interface TableControlsProps {
  controls: TableControlState;
  busy: boolean;
  selectedCount: number;
  /** A keep is waiting for the cup to lift. */
  keepQueued?: boolean;
  onDeal: () => void;
  onRoll: () => void;
  onKeep: () => void;
  onWatch: () => void;
  onSitOut: () => void;
  onLeave: () => void;
}

/** The moves the server will accept from this player now. */
export function TableControls({
  controls,
  busy,
  selectedCount,
  keepQueued = false,
  onDeal,
  onRoll,
  onKeep,
  onWatch,
  onSitOut,
  onLeave,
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
      <button
        type="button"
        className="verb-btn"
        disabled={busy || !controls.roll}
        onClick={onRoll}
      >
        Roll
      </button>
      <button
        type="button"
        className="verb-btn"
        disabled={busy || !(controls.keep || controls.keepQueue || keepQueued)}
        data-selected={selectedCount}
        onClick={onKeep}
      >
        {/* Placeholder words. */}
        {keepQueued ? 'Keeping when the cup lifts…' : 'Keep'}
      </button>
      {controls.watch && (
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
