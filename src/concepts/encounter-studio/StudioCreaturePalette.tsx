import { resolveNpcAppearance } from '@/generated/npcAppearanceCatalog';
import {
  chooseNpcAppearance,
  npcAppearanceOptions,
} from '@/npc-appearances/npcAppearanceChoices';
import { useState } from 'react';
import {
  castOf,
  castPlacementAppearanceAvailable,
  hasStandardCastLook,
  type CastMember,
} from '../world-building/cast';
import { availableRoleLook, type CastRole } from '../world-building/castRoles';
import { NpcLookPicker } from './NpcLookPicker';
import type { EncounterStudioSession } from './studioSession';

function PlacementChoice({
  member,
  session,
  onPlace,
  existingLooks,
}: {
  existingLooks: readonly string[];
  member: CastMember;
  session: EncounterStudioSession;
  onPlace(ref: string, appearanceRef: string): boolean;
}): React.JSX.Element {
  const modelRef = member.defaults?.modelRef ?? '';
  const standard = hasStandardCastLook(member);
  const [appearanceRef, setAppearanceRef] = useState(
    () =>
      modelRef ||
      (standard
        ? ''
        : (existingLooks.find((ref) => npcAppearanceOptions(ref).current) ??
          ''))
  );
  const [error, setError] = useState<string | null>(null);
  const look = npcAppearanceOptions(appearanceRef);
  const available = castPlacementAppearanceAvailable(member, appearanceRef);
  const change = (control: 'style' | 'skinPalette', value: string): void => {
    session.cancelTransients();
    try {
      setAppearanceRef(
        chooseNpcAppearance({ currentRef: appearanceRef, control, value })
      );
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };
  return (
    <section aria-label="Placement appearance">
      <h3>{member.name}</h3>
      <p className="es-help">{member.ref}</p>
      {modelRef && <p>{look.family?.defaultLook.displayName ?? modelRef}</p>}
      {!modelRef && existingLooks.length > 0 && (
        <>
          <label>
            Appearance for this placement
            <select
              aria-label="Appearance for this placement"
              value={appearanceRef}
              onChange={(event) => {
                session.cancelTransients();
                setAppearanceRef(event.target.value);
                setError(null);
              }}
            >
              <option value="" disabled={!standard}>
                {standard ? 'Standard monster look' : 'Choose an existing look'}
              </option>
              {[
                ...new Set([
                  ...existingLooks,
                  ...(appearanceRef ? [appearanceRef] : []),
                ]),
              ].map((ref) => {
                const current = npcAppearanceOptions(ref).current;
                return (
                  <option key={ref} value={ref} disabled={!current}>
                    {current?.displayName ?? `Unavailable: ${ref}`}
                  </option>
                );
              })}
            </select>
          </label>
          <p className="es-help">
            These looks are already used by this cast member in the site. This
            choice affects only the new placement, not the cast defaults.
          </p>
        </>
      )}
      {available && look.current?.look ? (
        <>
          <NpcLookPicker
            placement
            label="Preview looks"
            value={appearanceRef}
            onChange={(next) => {
              session.cancelTransients();
              setAppearanceRef(next);
              setError(null);
            }}
          />
          <label>
            Look
            <select
              aria-label="Placement look"
              value={look.current.look.style}
              onChange={(event) => change('style', event.target.value)}
            >
              {look.styles.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Skin tone
            <select
              aria-label="Placement skin tone"
              value={look.current.look.skinPalette}
              onChange={(event) => change('skinPalette', event.target.value)}
            >
              {look.skinPalettes.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <p role="status">
          {!modelRef
            ? available
              ? appearanceRef
                ? 'This model has one published look.'
                : 'Standard monster look.'
              : 'Choose a default look in the cast to place it.'
            : available
              ? 'This model has one published look.'
              : 'Model unavailable. Choose a published default look in the cast.'}
        </p>
      )}
      <button
        type="button"
        disabled={!available}
        onClick={() => {
          if (!onPlace(member.ref, appearanceRef))
            setError(
              'Placement could not start. Select the creature and look again.'
            );
          else setError(null);
        }}
      >
        Place on map
      </button>
      <p className="es-help">
        Click a highlighted hex to place one instance. The list stays here for
        the next one; each keeps its own look.
      </p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function ListPlacement({
  role,
  member,
  session,
  onPlace,
}: {
  role: CastRole;
  member: CastMember;
  session: EncounterStudioSession;
  onPlace: EncounterStudioSession['creatures']['armPlacement'];
}) {
  const [ref, select] = useState('');
  const [error, fail] = useState(false);
  const entries = role.lookRefs.map((key) => ({
    key,
    look: availableRoleLook([role], role.id, key)
      ? resolveNpcAppearance(key)
      : undefined,
  }));
  const missing = entries.some((e) => !e.look);
  const allowed = ref
    ? entries.some((e) => e.key === ref && e.look)
    : !!entries.length && !missing;
  return (
    <section aria-label="Placement appearance">
      <h3>{member.name}</h3>
      <label>
        Look
        <select
          aria-label="List look"
          value={ref}
          onChange={(e) => {
            session.cancelTransients();
            select(e.target.value);
            fail(false);
          }}
        >
          <option value="">Shuffle · {entries.length} looks</option>
          {entries.map(({ key, look }) => (
            <option key={key} value={key} disabled={!look}>
              {look?.displayName ?? `Unavailable: ${key}`}
            </option>
          ))}
        </select>
      </label>
      {!!entries.length && (
        <NpcLookPicker
          exact
          label="Choose a look"
          value={ref}
          entries={entries.flatMap((e) => e.look ?? [])}
          onChange={(next) => {
            session.cancelTransients();
            select(next);
            fail(false);
          }}
        />
      )}
      {!entries.length ? (
        <p>Add looks in Asset Library → Cast.</p>
      ) : missing ? (
        <p>
          Repair unavailable looks or idles in Asset Library before shuffling,
          or pick an available look.
        </p>
      ) : (
        <p className="es-help">
          {ref
            ? 'Use this exact look.'
            : 'Draw without repeats until the list runs out.'}{' '}
          Rules and behaviour stay with {member.name}.
        </p>
      )}
      <button
        type="button"
        disabled={!allowed}
        onClick={() => fail(!onPlace(member.ref, ref, role.id))}
      >
        Place on map
      </button>
      {error && <p role="alert">Choose the list and look again.</p>}
    </section>
  );
}

/** Lists the cast. Only picker state is local; placement stays
 * owner-controlled and writes a ref to the stat block, never its fields. */
export function StudioCreaturePalette({
  session,
  onConfigure,
  onPlace,
}: {
  session: EncounterStudioSession;
  onConfigure(): void;
  onPlace: EncounterStudioSession['creatures']['armPlacement'];
}): React.JSX.Element {
  const [selectedRef, setSelectedRef] = useState('');
  const [roleId, chooseRole] = useState('');
  const roles = session.document.draft.scene.castRoles ?? [];
  const role = roles.find((r) => r.id === roleId);
  const cast = castOf(session.document);
  const selected = cast.find((member) => member.ref === selectedRef) ?? cast[0];
  return (
    <section
      aria-label="Monsters and NPCs palette"
      className="es-creature-palette"
    >
      <h2>Monsters &amp; NPCs</h2>
      {!cast.length && (
        <p>No cast yet. Add one in Encounter, then place it here.</p>
      )}
      <button type="button" onClick={onConfigure}>
        Configure creatures
      </button>
      <ul aria-label="Cast">
        {cast.map((member) => (
          <li key={member.ref}>
            <button
              type="button"
              aria-pressed={selected?.ref === member.ref}
              onClick={() => {
                session.cancelTransients();
                setSelectedRef(member.ref);
              }}
            >
              {member.name}
            </button>
          </li>
        ))}
      </ul>
      {!!roles.length && (
        <label>
          Cast look list
          <select
            aria-label="Cast look list"
            value={role?.id ?? ''}
            onChange={(e) => {
              session.cancelTransients();
              chooseRole(e.target.value);
            }}
          >
            <option value="">Member’s own look</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} · {r.lookRefs.length}
              </option>
            ))}
          </select>
        </label>
      )}
      {selected && role && (
        <ListPlacement
          key={JSON.stringify([session.document.draft.id, selected.ref, role])}
          member={selected}
          role={role}
          session={session}
          onPlace={onPlace}
        />
      )}
      {selected && !role && (
        <PlacementChoice
          key={JSON.stringify([
            session.document.draft.id,
            selected.ref,
            selected.defaults?.modelRef,
          ])}
          member={selected}
          existingLooks={[
            ...new Set(
              session.document.draft.room.monsterDeclarations
                .filter((entry) => entry.ref === selected.ref)
                .flatMap((entry) =>
                  entry.appearanceRef ? [entry.appearanceRef] : []
                )
            ),
          ]}
          session={session}
          onPlace={onPlace}
        />
      )}
    </section>
  );
}
