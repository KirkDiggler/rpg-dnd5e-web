import styles from './TablePanel.module.css';
import type { TableControlState } from './tableState';

export interface TableControlsProps {
  controls: TableControlState;
  busy: boolean;
  selectedCount: number;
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
        disabled={busy || !controls.keep}
        data-selected={selectedCount}
        onClick={onKeep}
      >
        Keep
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
      <button
        type="button"
        className="verb-btn"
        disabled={busy}
        onClick={onSitOut}
      >
        {controls.sitOut.label}
      </button>
      <button
        type="button"
        className="verb-btn"
        disabled={busy}
        onClick={onLeave}
      >
        Leave
      </button>
      {controls.dealNote && (
        <div className={styles.hint} data-testid="table-deal-note">
          {controls.dealNote}
        </div>
      )}
    </div>
  );
}
