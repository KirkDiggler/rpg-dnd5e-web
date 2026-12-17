import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { exportDraftYaml, readDraftYaml } from '../encounter-studio/draftFile';
import { refusalJumps } from '../encounter-studio/refusalJump';
import { applyCastEdit, castMemberOf } from './cast';
import { setMonsterTemper, withBinding } from './monsterOrderEdits';
import type { MonsterTemplate } from './monsterTemplates';
import type { RoomDraftDocument } from './roomDraft';
import {
  moveRef,
  setMonsterWeaponAugment,
  weaponRefRefusal,
} from './weaponAugments';

const JAVELIN = 'dnd5e:weapons:javelin';
const LONGSWORD = 'dnd5e:weapons:longsword';
const CAPTAIN = 'dnd5e:monsters:guard-captain';

function castle(): { document: RoomDraftDocument; yaml: string } {
  const yaml = readFileSync(
    'src/concepts/encounter-studio/fixtures/the-mad-king.yaml',
    'utf8'
  );
  const read = readDraftYaml(yaml);
  if (!read.ok) throw new Error(read.refusal);
  return { document: { draft: read.draft, scope: read.scope }, yaml };
}

/** The template edit the cast form's Apply makes: the stat block as it is,
 * with the staged list on it. */
function withTemplateAugment(
  document: RoomDraftDocument,
  key: 'addWeapons' | 'removeWeapons',
  refs: string[] | undefined
): RoomDraftDocument {
  const template = structuredClone(
    castMemberOf(document, CAPTAIN)!.template!
  ) as MonsterTemplate;
  if (refs) template[key] = refs;
  else delete template[key];
  return applyCastEdit(document, { ref: CAPTAIN, template }, () => 'unused');
}

function withCaptainBinding(
  document: RoomDraftDocument,
  key: 'addWeapons' | 'removeWeapons',
  refs: string[]
): RoomDraftDocument {
  const room = document.draft.room;
  return {
    ...document,
    draft: {
      ...document.draft,
      room: {
        ...room,
        monsterBindings: withBinding(
          room.monsterBindings,
          'captain',
          setMonsterWeaponAugment(room.monsterBindings?.captain, key, refs)
        ),
      },
    },
  };
}

type CastleFile = {
  templates: Record<string, Record<string, unknown>>;
  room: { room: { monsterBindings: Record<string, Record<string, unknown>> } };
};

describe('add weapon and remove weapon (rpg-project#721)', () => {
  it('a ref the engine grammar refuses is said in its words', () => {
    expect(weaponRefRefusal(JAVELIN)).toBeNull();
    expect(weaponRefRefusal('dnd5e:spells:fire-bolt')).toBe(
      '"dnd5e:spells:fire-bolt" is not a weapon: use dnd5e:weapons:<id>'
    );
    expect(weaponRefRefusal('javelin')).toBe('"javelin" is not a ref.');
  });

  it('moves one entry and refuses an out-of-range move', () => {
    const refs = [JAVELIN, LONGSWORD, 'dnd5e:weapons:dagger'];
    expect(moveRef(refs, 2, 0)).toEqual([
      'dnd5e:weapons:dagger',
      JAVELIN,
      LONGSWORD,
    ]);
    expect(moveRef(refs, 0, 3)).toBe(refs);
  });

  it('an emptied list drops the key, and the binding when nothing is left', () => {
    expect(
      setMonsterWeaponAugment({ addWeapons: [JAVELIN] }, 'addWeapons', [])
    ).toBeUndefined();
    expect(
      setMonsterWeaponAugment(
        { temper: 'brave', addWeapons: [JAVELIN] },
        'addWeapons',
        []
      )
    ).toEqual({ temper: 'brave' });
  });

  it('another orders edit keeps both lists in authored order', () => {
    // Before #721 normalizeBinding never copied them: a temper erased both.
    const binding = {
      addWeapons: [JAVELIN, 'dnd5e:weapons:dagger'],
      removeWeapons: [LONGSWORD],
    };
    expect(setMonsterTemper(binding, 'brave')).toEqual({
      ...binding,
      temper: 'brave',
    });
  });

  it("the castle opens and saves its own bytes' lists unchanged", () => {
    // The castle authors no add or drop; its captain's javelin is in
    // `weapons`. Saving it writes neither key.
    const { document } = castle();
    const file = parse(exportDraftYaml(document, 'the-mad-king')) as CastleFile;
    expect(file.templates['guard-captain'].weapons).toEqual([
      LONGSWORD,
      JAVELIN,
    ]);
    for (const block of [
      ...Object.values(file.templates),
      ...Object.values(file.room.room.monsterBindings),
    ]) {
      expect(block).not.toHaveProperty('addWeapons');
      expect(block).not.toHaveProperty('removeWeapons');
    }
  });

  it('a stat block add and a placement drop survive export and import, in order, and clearing them writes the original bytes', () => {
    const { document } = castle();
    const before = exportDraftYaml(document, 'the-mad-king');
    let edited = withTemplateAugment(document, 'addWeapons', [
      JAVELIN,
      'dnd5e:weapons:dagger',
    ]);
    edited = withCaptainBinding(edited, 'removeWeapons', [
      'dnd5e:weapons:dagger',
      LONGSWORD,
    ]);
    const once = exportDraftYaml(edited, 'the-mad-king');
    const file = parse(once) as CastleFile;
    expect(file.templates['guard-captain'].addWeapons).toEqual([
      JAVELIN,
      'dnd5e:weapons:dagger',
    ]);
    expect(file.room.room.monsterBindings.captain.removeWeapons).toEqual([
      'dnd5e:weapons:dagger',
      LONGSWORD,
    ]);
    const again = readDraftYaml(once);
    if (!again.ok) throw new Error(again.refusal);
    expect(
      exportDraftYaml({ draft: again.draft, scope: again.scope }, again.key)
    ).toBe(once);

    let cleared = withTemplateAugment(edited, 'addWeapons', undefined);
    cleared = withCaptainBinding(cleared, 'removeWeapons', []);
    expect(exportDraftYaml(cleared, 'the-mad-king')).toBe(before);
  });

  it("PutDungeon's refusal of a list entry lands on the stat block or the placement (R17)", () => {
    const { document } = castle();
    const jumps = refusalJumps(
      [
        {
          path: 'templates.guard-captain.addWeapons[0]',
          message:
            '"dnd5e:spells:fire-bolt" is not a weapon: use dnd5e:weapons:<id>',
        },
        {
          path: 'room.room.monsterBindings.captain.removeWeapons[1]',
          message: '"x" is not a ref',
        },
      ],
      document
    );
    expect(jumps.map((jump) => jump.target)).toEqual([
      { kind: 'castMember', ref: CAPTAIN },
      { kind: 'creature', id: 'captain' },
    ]);
  });
});
