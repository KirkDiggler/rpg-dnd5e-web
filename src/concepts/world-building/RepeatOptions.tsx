import { PropTurnButtons } from './PropTurnButtons';

export interface RepeatSettings {
  mode: 'width' | 'hex' | 'custom';
  hexes: string;
  distance: string;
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
}: {
  label: string;
  settings: RepeatSettings;
  change: (settings: RepeatSettings) => void;
  hasWidth: boolean;
  degrees: number;
  turn: (delta: number) => void;
  cancel: () => void;
  valid: boolean;
}) {
  const hex = settings.mode === 'hex';
  return (
    <section
      aria-label="Repeat placement"
      className="wb-brush wb-repeat-options"
    >
      <strong>Repeat · {label}</strong>
      <label>
        Spacing
        <select
          value={settings.mode}
          onChange={(event) => {
            const mode = event.target.value as RepeatSettings['mode'];
            change({ ...settings, mode, lock: mode !== 'width' });
          }}
        >
          {hasWidth && <option value="width">Asset width</option>}
          <option value="hex">Hexes</option>
          <option value="custom">Custom distance</option>
        </select>
      </label>
      {settings.mode !== 'width' && (
        <>
          <label>
            {hex ? 'Hexes apart' : 'Scene units'}
            <input
              type="number"
              min={hex ? 1 : 0}
              step={hex ? 1 : 'any'}
              value={hex ? settings.hexes : settings.distance}
              onChange={(e) =>
                change({
                  ...settings,
                  [hex ? 'hexes' : 'distance']: e.target.value,
                })
              }
            />
          </label>
          <small>Center to center</small>
        </>
      )}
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
      {settings.lock && (
        <PropTurnButtons label="Turn repeat placement" onTurn={turn} />
      )}
      {valid ? (
        <small>
          Drag a row on the floor. Release to group it, then draw another.
        </small>
      ) : (
        <small role="alert">
          {hex
            ? 'Enter a positive whole number of hexes.'
            : 'Enter a positive distance.'}
        </small>
      )}
      <button type="button" onClick={cancel}>
        Done repeating
      </button>
    </section>
  );
}
