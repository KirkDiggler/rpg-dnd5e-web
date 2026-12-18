import type { WorldAtlasCatalog } from '@/rendering/worldMaterialTypes';
import { useState } from 'react';
import {
  WORLD_BUILDING_CATALOG,
  WORLD_BUILDING_CATALOG_BY_REF,
} from './catalog';
import { discoveryThumbnail, workshopEnabled } from './discoveryBridge';
import { PaletteDiscovery } from './PaletteDiscovery';
import {
  canPlaceLook,
  lookKey,
  mergeLooks,
  readLooks,
  type PropLook,
} from './regionPalette';
import './regionPalette.css';

const storageKey = 'studio.personal-prop-collections.v1';
interface Collection {
  name: string;
  looks: PropLook[];
}
function readShelf(): Collection[] | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(data)) return null;
    return data.map((row) => {
      if (typeof row?.name !== 'string' || !row.name.trim()) throw Error();
      return { name: row.name, looks: readLooks(row.looks) };
    });
  } catch {
    return null;
  }
}
function label(look: PropLook) {
  return WORLD_BUILDING_CATALOG_BY_REF.get(look.ref)?.label ?? look.ref;
}
function finish(look: PropLook, atlas?: WorldAtlasCatalog) {
  return (
    [
      ...new Set(
        look.overrides.map(
          (o) =>
            atlas?.materials.find((m) => m.ref === o.materialRef)
              ?.displayName ?? o.materialRef
        )
      ),
    ].join(' + ') || 'Original'
  );
}
interface Props {
  name: string;
  looks: PropLook[];
  atlas?: WorldAtlasCatalog;
  change: (looks: PropLook[]) => void;
  place: (look: PropLook) => void;
  repeat: (look: PropLook) => void;
}
export function RegionPalette({
  name,
  looks,
  atlas,
  change,
  place,
  repeat,
}: Props) {
  const [shelf, setShelf] = useState(readShelf);
  const [selected, select] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [filter, filterBy] = useState('');
  const [query, search] = useState('');
  const [discover, show] = useState(false);
  const [message, notify] = useState('');
  const chosen = looks.filter((l) => selected.includes(lookKey(l)));
  function add(more: PropLook[]) {
    const next = mergeLooks(looks, more);
    if (next.length !== looks.length) change(next);
  }
  function save() {
    const current = readShelf();
    const trimmed = title.trim();
    if (!current)
      return notify('Collections are unavailable. Nothing overwritten.');
    if (!trimmed || !chosen.length) return;
    if (current.some((c) => c.name.toLowerCase() === trimmed.toLowerCase()))
      return notify('Name already used. Choose a new collection name.');
    const next = [
      ...current,
      { name: trimmed, looks: structuredClone(chosen) },
    ];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setShelf(next);
      setTitle('');
      filterBy('');
      notify(`Saved ${trimmed} in this browser.`);
    } catch {
      notify('Could not save this collection. Check browser storage.');
    }
  }
  const matches = WORLD_BUILDING_CATALOG.filter((e) =>
    (e.label + ' ' + e.ref).toLowerCase().includes(query.toLowerCase().trim())
  );
  return (
    <section className="rp" aria-label={`${name} palette`}>
      <div className="rp-row">
        <b>
          {looks.length} {looks.length === 1 ? 'look' : 'looks'}
        </b>
        {workshopEnabled && (
          <button
            type="button"
            className="rp-primary"
            onClick={() => show(true)}
          >
            Discover{chosen.length ? ` · ${chosen.length} selected` : ''}
          </button>
        )}
      </div>
      {discover && (
        <PaletteDiscovery
          name={name}
          references={chosen.filter((l) => canPlaceLook(l, atlas))}
          atlas={atlas}
          add={(l) => add([l])}
          close={() => show(false)}
        />
      )}
      <input
        type="search"
        aria-label="Find props to add"
        placeholder="Find props to add…"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {query.trim() && (
        <div className="rp-results">
          {!matches.length && 'No matching props.'}
          {matches.map((e) => {
            const look = { ref: e.ref, overrides: [] };
            const added = looks.some((l) => lookKey(l) === lookKey(look));
            return (
              <button
                key={e.ref}
                type="button"
                disabled={added}
                title={e.ref}
                onClick={() => add([look])}
              >
                {e.thumbnail && <img loading="lazy" src={e.thumbnail} alt="" />}
                {added ? '✓' : '+'} {e.label} · Original
              </button>
            );
          })}
        </div>
      )}
      <details open={!!filter}>
        <summary>My collections · {shelf?.length ?? 0}</summary>
        {!shelf ? (
          <p>Browser collections unavailable. Nothing overwritten.</p>
        ) : (
          <>
            <input
              aria-label="New collection name"
              placeholder="New collection name"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button
              type="button"
              disabled={!title.trim() || !chosen.length}
              onClick={save}
            >
              Save selection
            </button>
            <small role="status">
              {message ||
                'Select looks below to save a reusable copy in this browser.'}
            </small>
            <input
              type="search"
              aria-label="Find collections"
              placeholder="Find collections…"
              value={filter}
              onChange={(e) => filterBy(e.target.value)}
            />
            {shelf
              .filter((c) =>
                c.name.toLowerCase().includes(filter.toLowerCase().trim())
              )
              .map((c) => (
                <div key={c.name} className="rp-collection">
                  <div className="rp-row">
                    <b>{c.name}</b>
                    <button type="button" onClick={() => add(c.looks)}>
                      Add all
                    </button>
                  </div>
                  {c.looks.map((l) => (
                    <button
                      key={lookKey(l)}
                      type="button"
                      disabled={looks.some((x) => lookKey(l) === lookKey(x))}
                      onClick={() => add([l])}
                    >
                      + {label(l)} · {finish(l, atlas)}
                    </button>
                  ))}
                </div>
              ))}
          </>
        )}
      </details>
      {!looks.length && (
        <small>
          Add a prop or copy looks from a collection. Nothing is placed until
          you choose Place or Repeat.
        </small>
      )}
      {looks.map((l) => {
        const key = lookKey(l);
        const available = canPlaceLook(l, atlas);
        const image =
          available &&
          (l.overrides.length
            ? discoveryThumbnail(l)
            : WORLD_BUILDING_CATALOG_BY_REF.get(l.ref)?.thumbnail);
        return (
          <article key={key} title={l.ref}>
            <label>
              <input
                type="checkbox"
                aria-label={`Select ${label(l)} · ${finish(l, atlas)}`}
                checked={selected.includes(key)}
                onChange={(e) =>
                  select(
                    e.target.checked
                      ? [...selected, key]
                      : selected.filter((x) => x !== key)
                  )
                }
              />
              {image && (
                <img
                  loading="lazy"
                  src={image}
                  alt=""
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
              )}
              <span>
                {label(l)}
                <small>{finish(l, atlas)}</small>
              </span>
            </label>
            {!available && <small>Unavailable in this catalog</small>}
            <div className="rp-row">
              <button
                type="button"
                disabled={!available}
                onClick={() => place(l)}
              >
                Place
              </button>
              <button
                type="button"
                disabled={!available}
                onClick={() => repeat(l)}
              >
                Repeat
              </button>
              <button
                type="button"
                onClick={() => {
                  change(looks.filter((x) => lookKey(x) !== key));
                  select(selected.filter((x) => x !== key));
                }}
              >
                Remove
              </button>
            </div>
          </article>
        );
      })}
    </section>
  );
}
