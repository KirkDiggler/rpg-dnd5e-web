import {
  resolveNpcAppearance,
  VILLAGE,
} from '@/generated/npcAppearanceCatalog';
import {
  npcActivityProfile,
  unsupportedNpcDefault,
} from '@/npc-activities/activityProfile';
import {
  NPC_APPEARANCE_FAMILIES,
  npcAppearanceOptions,
} from '@/npc-appearances/npcAppearanceChoices';
import { useState } from 'react';
import { NpcLookPicker } from '../encounter-studio/NpcLookPicker';
import { castIdleCounts, listActivities, supportsIdle } from './castIdle';
import { CastPreview } from './CastPreview';
import type { CastRole } from './castRoles';
import type { RoomDraft } from './roomDraft';
import { VillageControls } from './VillageControls';

export interface IdleControls {
  draft: RoomDraft;
  apply(roleId: string, idle: string, existing: boolean): boolean;
}

export function CastLibrary({
  roles,
  change,
  idleControls,
}: {
  idleControls?: IdleControls;
  roles: readonly CastRole[];
  change: (roles: CastRole[]) => void;
}) {
  const [query, search] = useState('');
  const [name, rename] = useState('');
  const [listId, chooseList] = useState('');
  const [draftIdle, stageIdle] = useState<string>();
  const [listDraft, stageList] = useState<string>();
  const [bulk, setBulk] = useState(false);
  const [walking, walk] = useState(false);
  const [ref, setRef] = useState(
    NPC_APPEARANCE_FAMILIES.find((f) => f.ref === 'dnd5e:npcs:village:male-01')
      ?.ref ?? NPC_APPEARANCE_FAMILIES[0]!.ref
  );
  const role = roles.find((r) => r.id === listId) ?? roles[0];
  const { current, family } = npcAppearanceOptions(ref);
  const added = role?.lookRefs.includes(ref);
  const profile = npcActivityProfile({ appearanceRef: ref });
  const savedIdle = role?.lookIdles?.[ref] ?? '';
  const idle = draftIdle ?? savedIdle;
  const invalid = unsupportedNpcDefault({ profile, defaultActivityRef: idle });
  const listIdle = listDraft ?? role?.defaultActivityRef ?? '';
  const counts =
    role &&
    idleControls &&
    castIdleCounts(idleControls.draft, role.id, listIdle);
  const compatible = supportsIdle(ref, listIdle);
  const effective = idle || (compatible ? listIdle : '');
  const usingList =
    listIdle && compatible
      ? `List default · ${listActivities.get(listIdle)}`
      : 'Appearance default';
  const incompatible =
    role?.lookRefs.filter(
      (key) => !role.lookIdles?.[key] && !supportsIdle(key, listIdle)
    ).length ?? 0;
  function pick(next: string) {
    setRef(next);
    stageIdle(undefined);
  }
  function selectList(id: string) {
    chooseList(id);
    stageIdle(undefined);
    stageList(undefined);
    setBulk(false);
  }
  const duplicate = roles.some(
    (r) => r.name.trim().toLowerCase() === name.trim().toLowerCase()
  );
  const entries = NPC_APPEARANCE_FAMILIES.map((f) => f.defaultLook).filter(
    (e) =>
      `${e.displayName} ${e.sourcePack} ${e.sourcePack.replaceAll('-', ' ')}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  function update(lookRefs: string[], saveIdle = false) {
    if (!role) return;
    const lookIdles = { ...role.lookIdles };
    for (const key of Object.keys(lookIdles))
      if (!lookRefs.includes(key)) delete lookIdles[key];
    if (saveIdle) {
      if (idle) lookIdles[ref] = idle;
      else delete lookIdles[ref];
    }
    const next: CastRole = { ...role, lookRefs, lookIdles };
    if (!Object.keys(lookIdles).length) delete next.lookIdles;
    change(roles.map((r) => (r === role ? next : r)));
    stageIdle(undefined);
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
          <CastPreview
            appearanceRef={ref}
            idle={invalid ? undefined : effective}
            walking={walking}
            walk={walk}
          />
          {!profile && !invalid && (
            <small>
              {listIdle
                ? 'List idle unsupported here. This character uses its own idle.'
                : 'This character has one idle. Walk is preview only.'}
            </small>
          )}
          {(profile || invalid) && (
            <label className="al-row">
              Look idle
              <select
                aria-label="Look idle"
                value={idle}
                onChange={(e) => {
                  stageIdle(e.target.value);
                  walk(false);
                }}
              >
                <option value="">{usingList}</option>
                {invalid && (
                  <option value={idle} disabled>
                    Unavailable: {idle}
                  </option>
                )}
                {Object.entries(profile?.activities ?? {})
                  .filter(([, a]) => !a.moving)
                  .map(([key, a]) => (
                    <option key={key} value={key}>
                      {a.label}
                    </option>
                  ))}
              </select>
              <small>
                {invalid
                  ? 'Idle unavailable. Choose a supported idle to repair this look.'
                  : 'Walk is preview only.'}
              </small>
            </label>
          )}
          <div className="al-row">
            <small>
              {current?.look
                ? `Style ${current.look.style} · Skin ${current.look.skinPalette}`
                : 'Original look'}
            </small>
            <button
              className="al-add"
              disabled={
                !role || (added && idle === savedIdle) || invalid || !current
              }
              onClick={() =>
                role &&
                update(added ? role.lookRefs : [...role.lookRefs, ref], true)
              }
            >
              {role
                ? added && idle !== savedIdle
                  ? 'Update look'
                  : `${added ? '✓ In' : 'Add to'} ${role.name}`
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
              onChange={(e) => selectList(e.target.value)}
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
              selectList(id);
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
          {role && idleControls && counts && (
            <section
              className="cast-list-idle"
              aria-label="Collection presentation"
            >
              <label>
                List default idle
                <select
                  aria-label="List default idle"
                  value={listIdle}
                  onChange={(e) => {
                    stageList(e.target.value);
                    setBulk(false);
                    walk(false);
                  }}
                >
                  <option value="">Appearance default</option>
                  {listIdle && !listActivities.has(listIdle) && (
                    <option disabled value={listIdle}>
                      Unavailable: {listIdle}
                    </option>
                  )}
                  {Array.from(listActivities, ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {incompatible > 0 && (
                <small>
                  {incompatible} incompatible{' '}
                  {incompatible === 1 ? 'look keeps its' : 'looks keep their'}{' '}
                  own idle.
                </small>
              )}
              <small>
                Placed: {counts.list} list · {counts.look} saved look ·{' '}
                {counts.individual} individual
                {counts.unsupported
                  ? ` · ${counts.unsupported} incompatible`
                  : ''}
              </small>
              {counts.list > 0 && (
                <label>
                  <input
                    type="checkbox"
                    checked={bulk}
                    onChange={(e) => setBulk(e.target.checked)}
                  />{' '}
                  Update {counts.list} existing{' '}
                  {counts.list === 1 ? 'placement' : 'placements'}
                </label>
              )}
              <button
                disabled={
                  (!!listIdle && !listActivities.has(listIdle)) ||
                  (listIdle === (role.defaultActivityRef ?? '') &&
                    !(bulk && counts.list))
                }
                onClick={() => {
                  if (
                    idleControls.apply(
                      role.id,
                      listIdle,
                      bulk && counts.list > 0
                    )
                  ) {
                    stageList(undefined);
                    setBulk(false);
                  }
                }}
              >
                Apply list idle
              </button>
            </section>
          )}
          {VILLAGE.choice(ref) || VILLAGE.realms.has(ref) ? (
            <VillageControls appearanceRef={ref} onChange={pick} />
          ) : (
            family &&
            family.looks.length > 1 && (
              <NpcLookPicker
                label="Appearance"
                placement
                value={ref}
                onChange={pick}
              />
            )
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
        {added && role && (
          <button
            aria-label={`Remove ${current?.displayName}`}
            onClick={() => update(role.lookRefs.filter((key) => key !== ref))}
          >
            Remove selected
          </button>
        )}
        {!!role?.lookRefs.length && (
          <NpcLookPicker
            exact
            label="Collected looks"
            entries={role.lookRefs.flatMap(
              (key) => resolveNpcAppearance(key) ?? []
            )}
            value={ref}
            onChange={pick}
          />
        )}
        {role?.lookRefs
          .filter((key) => !resolveNpcAppearance(key))
          .map((key) => (
            <button
              key={key}
              onClick={() => update(role.lookRefs.filter((v) => v !== key))}
            >
              Remove unavailable: {key}
            </button>
          ))}
      </footer>
    </>
  );
}
