import type { WorldAtlasCatalog } from '@/rendering/worldMaterialTypes';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EncounterStudioView } from '../encounter-studio/studioSession';
import { StudioViewTabs } from '../encounter-studio/StudioViewTabs';
import './assetLibrary.css';
import { CastLibrary, type IdleControls } from './CastLibrary';
import type { CastRole } from './castRoles';
import { workshopEnabled, workshopOrigin } from './discoveryBridge';
import {
  includeSavedLooks,
  originals,
  readLibrary,
  searchLibrary,
  type LibraryLook,
} from './libraryCatalog';
import { LibraryPreview, type PreviewMode } from './LibraryPreview';
import { RegionPalette } from './RegionPalette';
import { lookKey, mergeLooks, type PropLook } from './regionPalette';
import type { RoomRegion } from './roomDraft';

interface Props {
  open: boolean;
  start?: PropLook;
  switchView: (view: EncounterStudioView) => void;
  close: () => void;
  regions: RoomRegion[];
  target?: RoomRegion;
  roles?: CastRole[];
  idleControls?: IdleControls;
  changeRoles?: (roles: CastRole[]) => void;
  choose: (id: string) => void;
  looks: PropLook[];
  change: (looks: PropLook[]) => void;
  atlas?: WorldAtlasCatalog;
}
const tabs = {
  room: 'Goes well with',
  visual: 'Looks similar',
  semantic: 'Similar use',
  collections: 'Collections',
};
const facets = ['build', 'ornament', 'wear', 'crack', 'finish', 'condition'];
function Tile({
  row,
  pick,
  active = false,
}: {
  row: LibraryLook;
  pick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className="al-tile"
      aria-pressed={active}
      title={`${row.entry.label} · ${row.option}`}
      onClick={pick}
    >
      {row.image ? (
        <img src={row.image} alt="" loading="lazy" />
      ) : (
        <span>No image</span>
      )}
      <strong>{row.entry.label}</strong>
      <small>{row.option}</small>
    </button>
  );
}
function libraryRows(data: unknown, atlas?: WorldAtlasCatalog) {
  const enriched = readLibrary(data, atlas);
  const refs = new Set(enriched.map((r) => r.entry.ref));
  return [...enriched, ...originals.filter((r) => !refs.has(r.entry.ref))];
}
export function PaletteDiscovery({
  open,
  start,
  switchView,
  close,
  regions,
  target,
  roles = [],
  idleControls,
  changeRoles,
  choose,
  looks,
  change,
  atlas,
}: Props) {
  const [cast, setCast] = useState(false);
  const showCast = !target || cast;
  const frame = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const gallery = useRef<HTMLDivElement>(null);
  const [raw, receiveRows] = useState<unknown>();
  const [offline, setOffline] = useState(false);
  const catalog = useMemo(
    () => (raw && !offline ? libraryRows(raw, atlas) : originals),
    [raw, atlas, offline]
  );
  const rows = useMemo(
    () => includeSavedLooks(catalog, looks, atlas),
    [catalog, looks, atlas]
  );
  const byKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows]);
  const [selected, select] = useState<string>();
  const [compare, setCompare] = useState<string>();
  const [query, search] = useState('');
  const [filters, filter] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<PreviewMode>('Texture');
  const [reset, setReset] = useState(0);
  const [size, resize] = useState(144);
  const [limit, setLimit] = useState(60);
  const [tab, setTab] = useState<keyof typeof tabs>('room');
  const [pins, pin] = useState<string[]>([]);
  const [hits, setHits] = useState<Record<string, string[]> | null>(null);
  const request = useRef(0);
  const [trail, remember] = useState<string[]>([]);
  const [scroll, setScroll] = useState(0);
  const results = useMemo(
    () => searchLibrary(rows, query, filters),
    [rows, query, filters]
  );
  const current = (selected && byKey.get(selected)) || results[0];
  const second = compare && byKey.get(compare);
  const variants = useMemo(
    () => rows.filter((r) => r.entry.ref === current?.entry.ref),
    [rows, current]
  );
  const inPalette = looks.some((l) => lookKey(l) === current?.key);
  const references = useMemo(
    () => pins.filter((k) => looks.some((l) => lookKey(l) === k)),
    [pins, looks]
  );
  const options = useMemo(
    () =>
      facets.map(
        (k) =>
          [
            k,
            [
              ...new Set(
                rows.map((r) => r.facts[k]).filter((v) => v && v !== 'unknown')
              ),
            ],
          ] as const
      ),
    [rows]
  );
  useLayoutEffect(() => {
    if (!open) return;
    if (start) {
      select(lookKey(start));
      setCast(false);
    }
    const node = dialog.current!;
    node.showModal();
    if (gallery.current) gallery.current.scrollTop = scroll;
    return () => node.close();
  }, [open, start, scroll]);
  useEffect(() => {
    if (!open || showCast || !workshopEnabled) return;
    const timer = setTimeout(() => {
      setOffline(true);
      filter({});
    }, 9000);
    function receive(e: MessageEvent) {
      if (
        e.origin !== workshopOrigin ||
        !frame.current ||
        e.source !== frame.current.contentWindow
      )
        return;
      if (e.data?.type === 'library.catalog' && Array.isArray(e.data.records)) {
        clearTimeout(timer);
        setOffline(false);
        receiveRows(e.data.records);
        return;
      }
      if (e.data?.type === 'library.ranked' && e.data.id === request.current) {
        const { visual, semantic, room } = e.data;
        setHits(
          [visual, semantic, room].every(Array.isArray)
            ? { visual, semantic, room }
            : {}
        );
      }
    }
    window.addEventListener('message', receive);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
    };
  }, [open, showCast]);
  useEffect(() => {
    const id = ++request.current;
    setHits(null);
    if (!open || !raw || !current || offline) return;
    const timer = setTimeout(
      () =>
        frame.current?.contentWindow?.postMessage(
          {
            type: 'library.rank',
            id,
            key: current.key,
            pins: references,
            filters,
          },
          workshopOrigin
        ),
      100
    );
    return () => clearTimeout(timer);
  }, [open, current, raw, filters, references, offline]);
  function inspect(r: LibraryLook) {
    if (current && current.key !== r.key)
      remember((t) => [...t.slice(-49), current.key]);
    select(r.key);
  }
  function restart() {
    select(undefined);
    setLimit(60);
    if (gallery.current) gallery.current.scrollTop = 0;
  }
  function leave() {
    setScroll(gallery.current?.scrollTop ?? 0);
    close();
  }
  const refRows = looks.flatMap((l) => byKey.get(lookKey(l)) ?? []);
  const navigation = (
    <>
      <StudioViewTabs
        active="library"
        switchView={(next) => {
          leave();
          switchView(next);
        }}
      />
      {changeRoles && (
        <div className="al-row">
          <button
            disabled={!target}
            aria-pressed={!showCast}
            onClick={() => setCast(false)}
          >
            Props
          </button>
          <button aria-pressed={showCast} onClick={() => setCast(true)}>
            Cast
          </button>
        </div>
      )}
    </>
  );
  if (showCast || !target)
    return createPortal(
      <dialog
        ref={dialog}
        className="asset-library"
        aria-label="Asset Library"
        onCancel={(e) => {
          e.preventDefault();
          leave();
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <header className="al-bar">{navigation}</header>
        {open && changeRoles && (
          <CastLibrary
            roles={roles}
            change={changeRoles}
            idleControls={idleControls}
          />
        )}
      </dialog>,
      document.body
    );
  return createPortal(
    <dialog
      ref={dialog}
      className="asset-library"
      aria-label="Asset Library"
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {open && workshopEnabled && (
        <iframe
          hidden
          ref={frame}
          title="Local discovery data"
          src={`${workshopOrigin}/library.html`}
        />
      )}
      <header className="al-bar">
        {navigation}
        <label>
          Furnishing{' '}
          <select
            aria-label="Furnishing region"
            value={target.id}
            onChange={(e) => {
              choose(e.target.value);
              pin([]);
            }}
          >
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="al-body">
        <aside className="al-catalog">
          <input
            type="search"
            autoFocus
            aria-label="Search the library"
            value={query}
            placeholder="Search props, finishes, uses…"
            onChange={(e) => {
              search(e.target.value);
              restart();
            }}
          />
          <div className="al-row">
            <b>{results.length} props</b>
            <input
              type="range"
              aria-label="Thumbnail size"
              min="98"
              max="260"
              value={size}
              onChange={(e) => resize(+e.target.value)}
            />
            <button
              onClick={() => {
                filter({});
                search('');
                restart();
              }}
            >
              Clear
            </button>
          </div>
          {raw && !offline ? (
            <details>
              <summary>
                Filters · {Object.values(filters).filter(Boolean).length} active
              </summary>
              <div className="al-facets">
                {options.map(([k, values]) => (
                  <label key={k}>
                    {k}
                    <select
                      value={filters[k] ?? ''}
                      onChange={(e) => {
                        filter({ ...filters, [k]: e.target.value });
                        restart();
                      }}
                    >
                      <option value="">All</option>
                      {values.map((v) => (
                        <option key={v} value={v}>
                          {v === 'none' ? 'Not spotted' : v}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </details>
          ) : (
            <small>
              {workshopEnabled && !offline
                ? 'Loading finishes…'
                : 'Catalog only · discovery offline'}
            </small>
          )}
          <div
            className="al-grid"
            ref={gallery}
            style={{
              gridTemplateColumns: `repeat(auto-fill,minmax(min(100%,${size}px),1fr))`,
            }}
          >
            {results.slice(0, limit).map((r) => (
              <Tile
                key={r.key}
                row={r}
                active={r.entry.ref === current?.entry.ref}
                pick={() => inspect(r)}
              />
            ))}
            {limit < results.length && (
              <button onClick={() => setLimit((n) => n + 60)}>Show more</button>
            )}
            {!results.length && <p>No matches. Try fewer filters.</p>}
          </div>
        </aside>
        <main className="al-inspect">
          {current ? (
            <>
              <div className="al-row">
                <button
                  disabled={!trail.length}
                  onClick={() => {
                    select(trail.at(-1));
                    remember((t) => t.slice(0, -1));
                  }}
                >
                  ← Back
                </button>
                <h2>{current.entry.label}</h2>
                <button
                  onClick={() => setCompare(second ? undefined : current.key)}
                >
                  {second ? 'End comparison' : 'Compare'}
                </button>
              </div>
              <div className="al-row">
                {(['Texture', 'Clay', 'Wireframe'] as const).map((m) => (
                  <button
                    key={m}
                    aria-pressed={m === mode}
                    onClick={() => setMode(m)}
                  >
                    {m}
                  </button>
                ))}
                <button onClick={() => setReset((n) => n + 1)}>
                  Reset view
                </button>
                <small>
                  Drag to orbit · Scroll to zoom · Right-drag to pan
                </small>
              </div>
              <div className="al-stages">
                {open && second && (
                  <LibraryPreview
                    key="fixed"
                    row={second}
                    mode={mode}
                    reset={reset}
                    action={
                      <button
                        onClick={() => {
                          setCompare(current.key);
                          inspect(second);
                        }}
                      >
                        Swap
                      </button>
                    }
                  />
                )}
                {open && (
                  <LibraryPreview
                    key="active"
                    row={current}
                    mode={mode}
                    reset={reset}
                  />
                )}
              </div>
              <div className="al-row">
                <b>
                  {variants.length === 1
                    ? 'Original'
                    : `${variants.length} finishes`}
                </b>
                {current.entry.source === 'generated' && (
                  <small>
                    {current.entry.asset.boundsMeters
                      .map((n) => n.toFixed(2))
                      .join(' × ')}{' '}
                    m
                  </small>
                )}
                <button
                  className="al-add"
                  disabled={inPalette}
                  onClick={() => change(mergeLooks(looks, [current.look]))}
                >
                  {inPalette
                    ? `✓ In ${target.name}`
                    : `+ Add to ${target.name}`}
                </button>
              </div>
              <div className="al-finishes">
                {variants.map((r) => (
                  <button
                    key={r.key}
                    aria-pressed={r.key === current.key}
                    onClick={() => inspect(r)}
                  >
                    {r.image && <img src={r.image} alt="" />}
                    {r.option}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>Search for a prop to inspect it.</p>
          )}
        </main>
        <aside className="al-related">
          <div className="al-row">
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
              >
                {tabs[k]}
              </button>
            ))}
          </div>
          {tab === 'collections' ? (
            <div className="rp-panel">
              <RegionPalette
                key={target.id}
                collect
                name={target.name}
                looks={looks}
                change={change}
                atlas={atlas}
                browse={(l) => {
                  const r = l && byKey.get(lookKey(l));
                  if (r) inspect(r);
                }}
              />
            </div>
          ) : (
            current && (
              <>
                <div className="al-swatches">
                  {current.colors.map((c, i) => (
                    <i key={i} style={{ background: c }} title={c} />
                  ))}
                </div>
                {current.description && (
                  <details>
                    <summary>
                      About this prop · catalog and observations
                    </summary>
                    <p>{current.description}</p>
                  </details>
                )}
                <small>
                  {tab === 'room' && references.length
                    ? `Based on ${references.length} palette references`
                    : `Based on ${current.entry.label} · ${current.option}`}
                </small>
                <div className="al-grid">
                  {hits?.[tab]?.map((k) => {
                    const r = byKey.get(k);
                    return r ? (
                      <Tile key={k} row={r} pick={() => inspect(r)} />
                    ) : null;
                  })}
                </div>
                {!raw || offline || (hits && !hits[tab]) ? (
                  <small>Recommendations unavailable.</small>
                ) : !hits ? (
                  <small>Finding matches…</small>
                ) : (
                  !hits[tab].length && (
                    <small>No other matches for these filters.</small>
                  )
                )}
              </>
            )
          )}
        </aside>
      </div>
      <footer className="al-strip">
        <div>
          <strong>
            {target.name} · {looks.length}
          </strong>
          <button onClick={() => setTab('collections')}>
            Manage collection
          </button>
        </div>
        {!looks.length && (
          <small>
            Collect looks here, then return to the map to place them.
          </small>
        )}
        {refRows.map((r) => (
          <div key={r.key} className="al-reference">
            <Tile row={r} pick={() => inspect(r)} />
            <button
              aria-pressed={references.includes(r.key)}
              onClick={() =>
                pin((p) =>
                  p.includes(r.key)
                    ? p.filter((k) => k !== r.key)
                    : [
                        ...p.filter(
                          (k) => byKey.get(k)?.entry.ref !== r.entry.ref
                        ),
                        r.key,
                      ]
                )
              }
            >
              {references.includes(r.key) ? '✓ Reference' : 'Use as reference'}
            </button>
          </div>
        ))}
      </footer>
    </dialog>,
    document.body
  );
}
