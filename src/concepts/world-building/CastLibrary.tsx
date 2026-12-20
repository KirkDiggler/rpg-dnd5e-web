import { resolveNpcAppearance } from '@/generated/npcAppearanceCatalog';
import {
  NPC_APPEARANCE_FAMILIES,
  npcAppearanceOptions,
} from '@/npc-appearances/npcAppearanceChoices';
import { useState } from 'react';
import { NpcLookPicker } from '../encounter-studio/NpcLookPicker';
import { CastPreview } from './CastPreview';
import type { CastRole } from './castRoles';

export function CastLibrary({
  roles,
  change,
}: {
  roles: readonly CastRole[];
  change: (roles: CastRole[]) => void;
}) {
  const [query, search] = useState('');
  const [name, rename] = useState('');
  const [listId, chooseList] = useState('');
  const [ref, pick] = useState(
    NPC_APPEARANCE_FAMILIES.find((f) => f.ref === 'dnd5e:npcs:village:male-01')
      ?.ref ?? NPC_APPEARANCE_FAMILIES[0]!.ref
  );
  const role = roles.find((r) => r.id === listId) ?? roles[0];
  const { current, family } = npcAppearanceOptions(ref);
  const added = role?.lookRefs.includes(ref);
  const duplicate = roles.some(
    (r) => r.name.trim().toLowerCase() === name.trim().toLowerCase()
  );
  const entries = NPC_APPEARANCE_FAMILIES.map((f) => f.defaultLook).filter(
    (e) =>
      `${e.displayName} ${e.sourcePack}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  function update(lookRefs: string[]) {
    change(roles.map((r) => (r === role ? { ...r, lookRefs } : r)));
  }
  return (
    <>
      <div className="al-body cast-library">
        <aside className="al-catalog">
          <input
            type="search"
            aria-label="Search characters"
            placeholder="Search characters or packs…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <strong>{entries.length} characters</strong>
          {entries.length ? (
            <NpcLookPicker
              label="Characters"
              entries={entries}
              value={ref}
              onChange={pick}
            />
          ) : (
            <p>No characters match.</p>
          )}
        </aside>
        <main className="al-inspect">
          <div className="al-row">
            <h2>{family?.defaultLook.displayName}</h2>
            <small>
              {current?.sourcePack
                .replace(/^polygon-/, '')
                .replaceAll('-', ' ')}
            </small>
          </div>
          <CastPreview appearanceRef={ref} />
          <div className="al-row">
            <small>
              {current?.look
                ? `Style ${current.look.style} · Skin ${current.look.skinPalette}`
                : 'Original look'}
            </small>
            <button
              className="al-add"
              disabled={!role || added || !current}
              onClick={() => role && update([...role.lookRefs, ref])}
            >
              {role
                ? `${added ? '✓ In' : 'Add to'} ${role.name}`
                : 'Create a list to add looks'}
            </button>
          </div>
        </main>
        <aside className="al-related">
          <h2>Cast lists</h2>
          {!!roles.length && (
            <select
              aria-label="Cast list"
              value={role?.id}
              onChange={(e) => chooseList(e.target.value)}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.lookRefs.length}
                </option>
              ))}
            </select>
          )}
          <form
            className="al-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || duplicate) return;
              const id = crypto.randomUUID();
              change([...roles, { id, name: name.trim(), lookRefs: [] }]);
              chooseList(id);
              rename('');
            }}
          >
            <input
              aria-label="New list name"
              maxLength={120}
              placeholder="New list, e.g. Nobles"
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <button disabled={!name.trim() || duplicate}>Create list</button>
          </form>
          {duplicate && <small>That list already exists.</small>}
          <small>
            Available across the site. Shuffling changes looks only.
          </small>
          {family && family.looks.length > 1 && (
            <NpcLookPicker
              label="Appearance"
              placement
              value={ref}
              onChange={pick}
            />
          )}
        </aside>
      </div>
      <footer className="al-strip cast-strip">
        <strong>
          {role?.name ?? 'Cast'} · {role?.lookRefs.length ?? 0}
        </strong>
        {!role?.lookRefs.length && (
          <small>Collect looks here, then choose a cast member in 3D.</small>
        )}
        {role?.lookRefs.map((key) => {
          const look = resolveNpcAppearance(key);
          const title = look?.displayName ?? `Unavailable: ${key}`;
          return (
            <div className="al-reference" key={key}>
              <button
                disabled={!look}
                aria-pressed={ref === key}
                onClick={() => pick(key)}
              >
                {title}
              </button>
              <button
                aria-label={`Remove ${title}`}
                onClick={() => update(role.lookRefs.filter((v) => v !== key))}
              >
                Remove
              </button>
            </div>
          );
        })}
      </footer>
    </>
  );
}
