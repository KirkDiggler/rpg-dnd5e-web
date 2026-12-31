import { useState } from 'react';
import {
  reviewModes,
  type IndexChanges,
  type IndexFields,
  type ReviewMode,
} from './indexReview';
import type { LibraryLook } from './libraryCatalog';
import { displayIntent, intentChoices } from './regionSuggestions';

export function PackBrowser({
  packs,
  pack,
  mode,
  choose,
}: {
  packs: [string, number][];
  pack: string;
  mode: ReviewMode;
  choose: (pack: string, mode: ReviewMode) => void;
}) {
  return (
    <div className="al-index al-packs">
      <fieldset>
        <legend>Installed packs</legend>
        <div className="al-row">
          {packs.map(([name, n]) => (
            <button
              key={name}
              aria-label={name}
              aria-pressed={pack === name}
              onClick={() => choose(pack === name ? '' : name, mode)}
            >
              {name} <span>{n}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Index review</legend>
        <div className="al-row">
          {reviewModes.map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => choose(pack, m)}
            >
              {m}
            </button>
          ))}
        </div>
      </fieldset>
      {mode === 'Missing' && (
        <small>
          No use, or no label or proposal for quality, style or material.
        </small>
      )}
      {mode === 'Unreviewed' && (
        <small>Includes unconfirmed AI suggestions and changed evidence.</small>
      )}
    </div>
  );
}
const choices = {
  quality: ['Makeshift', 'Simple', 'Fine', 'Luxurious'],
  style: [
    'Military',
    'Royal',
    'Scholarly',
    'Rustic',
    'Arcane',
    'Wild',
    'Industrial',
    'Religious',
  ],
  rooms: intentChoices.purposes,
  material:
    'Wood Metal Stone Fabric Leather Glass Ceramic Paper Rope Plant Bone Food Wax Water'.split(
      ' '
    ),
  condition: ['unknown', 'damage', 'wear', 'none'],
};
const condition: Record<string, string> = {
  unknown: 'Unknown',
  damage: 'Damaged',
  wear: 'Worn',
  none: 'No damage spotted',
};
const list = (s: string) => [
  ...new Set(
    s
      .split(',')
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean)
  ),
];
export function IndexEditor({
  row,
  save,
  types,
  uses,
}: {
  row: LibraryLook;
  save: (patch: IndexChanges) => Promise<void>;
  types: string[];
  uses: string[];
}) {
  const [open, show] = useState(false),
    [busy, setBusy] = useState(false),
    [status, message] = useState('');
  const [changes, update] = useState<IndexChanges>({});
  const info = row.review;
  if (!info) return null;
  const fields: IndexFields = {
    type: row.assignment?.type ?? '',
    names: row.assignment?.names ?? [],
    uses: row.assignment?.uses ?? [],
    style: row.traits?.style ?? [],
    quality: row.traits?.quality ?? [],
    material: row.traits?.material ?? [],
    condition: row.facts.condition ?? 'unknown',
    rooms: [],
    ...info.patch,
  };
  function change(k: keyof IndexFields, v: string | string[] | null) {
    message('');
    update((c) => ({ ...c, [k]: v }));
  }
  function reset(k: keyof IndexFields) {
    return Object.hasOwn(info!.patch, k) ? (
      <button
        type="button"
        disabled={changes[k] === null}
        onClick={() => change(k, null)}
      >
        {changes[k] === null ? 'Reverting' : 'Revert'}
      </button>
    ) : null;
  }
  async function submit() {
    setBusy(true);
    message('');
    try {
      await save(changes);
      update({});
      message('Saved locally');
    } catch (e) {
      message(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }
  function chips(k: keyof typeof choices, label: string) {
    const value = changes[k] ?? fields[k];
    const proposed =
      k === 'quality' || k === 'style' || k === 'material'
        ? info!.proposal[k]
        : [];
    return (
      <fieldset>
        <legend>{label}</legend>
        <div className="al-row">
          {choices[k].map((s) => {
            const on =
              typeof value === 'string' ? value === s : value.includes(s);
            return (
              <button
                type="button"
                key={s}
                aria-pressed={on}
                onClick={() =>
                  change(
                    k,
                    k === 'condition'
                      ? s
                      : k === 'quality'
                        ? on
                          ? []
                          : [s]
                        : on
                          ? (value as string[]).filter((t) => t !== s)
                          : [...value, s]
                  )
                }
              >
                {k === 'condition' ? condition[s] : displayIntent(s)}
              </button>
            );
          })}
          {reset(k)}
        </div>
        {proposed.length > 0 && (
          <small>
            AI suggests {proposed.join(' · ')}{' '}
            <button type="button" onClick={() => change(k, proposed)}>
              Use suggestion
            </button>{' '}
            <button type="button" onClick={() => change(k, fields[k])}>
              {Array.isArray(fields[k]) && fields[k].length
                ? 'Keep current'
                : 'Leave unknown'}
            </button>
            {Object.hasOwn(changes, k) &&
              changes[k] !== null &&
              ' · Pending save'}
          </small>
        )}
      </fieldset>
    );
  }
  if (info.revision === undefined)
    return <small>Index editing offline · {info.pack}</small>;
  return (
    <div className="al-index al-editor">
      <div className="al-row">
        <button type="button" aria-expanded={open} onClick={() => show(!open)}>
          Edit indexing
        </button>
        <small>
          {info.pack}{' '}
          {Object.keys(info.patch).length ? '· Locally corrected' : ''}{' '}
          {info.stale ? '· Source changed' : ''}
        </small>
      </div>
      {open && (
        <div className="al-index-form" aria-busy={busy}>
          <strong>{row.entry.label} · all finishes</strong>
          <label>
            Type
            <input
              list="index-types"
              value={String(changes.type ?? fields.type)}
              onChange={(e) => change('type', e.target.value.toLowerCase())}
            />
          </label>
          <datalist id="index-types">
            {types.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          {reset('type')}
          {(['names', 'uses'] as const).map((k) => (
            <div key={k}>
              <label>
                {k === 'names' ? 'Alternative names' : 'Uses'} · comma separated
                <input
                  key={JSON.stringify(fields[k])}
                  defaultValue={fields[k].join(', ')}
                  onChange={(e) => change(k, list(e.target.value))}
                />
              </label>
              {reset(k)}
            </div>
          ))}
          <details>
            <summary>Existing uses</summary>
            <small>{uses.join(' · ')}</small>
          </details>
          {chips('quality', 'Quality')}
          {chips('style', 'Style')}
          {chips('rooms', 'Room suitability')}
          <small>
            Choosing rooms replaces inferred suitability. Revert to restore it.
          </small>
          <strong>This finish only · {row.option}</strong>
          {chips('material', 'Material')}
          {chips('condition', 'Condition')}
          <div className="al-row">
            <button
              type="button"
              disabled={busy || !Object.keys(changes).length}
              onClick={submit}
            >
              {busy ? 'Saving…' : 'Save locally'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                update({});
                message('');
                show(false);
              }}
            >
              Cancel
            </button>
            <small role="status">{status}</small>
          </div>
        </div>
      )}
    </div>
  );
}
