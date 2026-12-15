import { PropTurnButtons } from './PropTurnButtons';
import { SpacingFields, type SpacingValues } from './SpacingFields';

export interface RepeatSettings extends SpacingValues {
  centered: boolean;
  lock: boolean;
}

export function RepeatOptions({
  label,
  settings,
  change,
  hasWidth,
  degrees,
  turn,
  cancel,
  valid,
  waiting,
}: {
  label: string;
  settings: RepeatSettings;
  change: (settings: RepeatSettings) => void;
  hasWidth: boolean;
  degrees: number;
  turn: (delta: number) => void;
  cancel: () => void;
  valid: boolean;
  waiting: boolean;
}) {
  const hex = settings.mode === 'hex';
  return (
    <section
      aria-label="Repeat placement"
      className="wb-brush wb-repeat-options"
    >
      <strong>Repeat · {label}</strong>
      <SpacingFields
        values={settings}
        hasWidth={hasWidth}
        change={(next) =>
          change({
            ...settings,
            ...next,
            lock:
              next.mode === settings.mode
                ? settings.lock
                : next.mode === 'width'
                  ? false
                  : settings.mode === 'width'
                    ? true
                    : settings.lock,
          })
        }
      />
      {hex && (
        <label>
          <input
            type="checkbox"
            checked={settings.centered}
            onChange={(e) =>
              change({ ...settings, centered: e.target.checked })
            }
          />{' '}
          Center on hexes
        </label>
      )}
      <label>
        <input
          type="checkbox"
          checked={settings.lock}
          onChange={(e) => change({ ...settings, lock: e.target.checked })}
        />{' '}
        Lock rotation{settings.lock ? ` · ${degrees}°` : ''}
      </label>
      {settings.mode === 'width' && settings.lock && (
        <small>
          Asset width keeps a fixed step when rotated. Choose Touching to fit
          edges to the direction of the row.
        </small>
      )}
      {settings.lock && (
        <PropTurnButtons label="Turn repeat placement" onTurn={turn} />
      )}
      {valid ? (
        <small>
          Drag a row on the floor. Release to group it, then draw another.
        </small>
      ) : (
        <small role="alert">
          {waiting
            ? 'Mesh bounds unavailable. Wait for the model or use center spacing.'
            : hex
              ? 'Enter a positive whole number of hexes.'
              : settings.mode === 'gap'
                ? 'Enter a non-negative gap.'
                : 'Enter a positive distance.'}
        </small>
      )}
      <button type="button" onClick={cancel}>
        Done repeating
      </button>
    </section>
  );
}
