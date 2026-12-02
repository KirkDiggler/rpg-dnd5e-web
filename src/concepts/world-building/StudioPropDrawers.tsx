import { useState } from 'react';
import type { usePropDrawers } from './usePropDrawers';

export function StudioPropDrawers({
  state: s,
  search,
  onSearch,
}: {
  state: ReturnType<typeof usePropDrawers>;
  search: string;
  onSearch: (q: string) => void;
}) {
  const [draft, setDraft] = useState('');
  return (
    <section className="wb-drawers" aria-label="Asset lists">
      <div role="group" aria-label="Show assets" className="wb-list-views">
        <button
          type="button"
          aria-pressed={!s.only}
          onClick={() => {
            if (s.only) {
              s.setOnly(false);
              onSearch('');
            }
          }}
        >
          All assets
        </button>
        {s.library.drawers.map((list) => (
          <button
            key={list.name}
            type="button"
            aria-pressed={s.only && s.drawer.name === list.name}
            onClick={() => {
              if (!s.only || s.drawer.name !== list.name) {
                s.setName(list.name);
                s.setOnly(true);
                onSearch('');
              }
            }}
          >
            {list.name} ({list.refs.length})
          </button>
        ))}
      </div>
      <details>
        <summary>Organize assets</summary>
        <div>
          <input
            aria-label="New list name"
            placeholder="List name"
            maxLength={64}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={() => {
              s.create(draft);
              setDraft('');
            }}
          >
            Create list
          </button>
        </div>
        <button
          type="button"
          disabled={
            !search.trim() || s.library.searches.includes(search.trim())
          }
          onClick={() => s.saveSearch(search)}
        >
          Save current search
        </button>
        {s.library.searches.map((q) => (
          <div key={q}>
            <button
              type="button"
              aria-label={`Use saved search ${q}`}
              onClick={() => {
                s.setOnly(false);
                onSearch(q);
              }}
            >
              {q}
            </button>
            <button
              type="button"
              aria-label={`Remove saved search ${q}`}
              onClick={() => s.removeSearch(q)}
            >
              ×
            </button>
          </div>
        ))}
      </details>
      {s.notice && <small role="status">{s.notice}</small>}
      {s.only && !s.drawer.refs.length && (
        <small>
          Nothing in {s.drawer.name} yet. In All assets, choose “+ Add to{' '}
          {s.drawer.name}” on a prop.
        </small>
      )}
    </section>
  );
}
