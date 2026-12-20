import { expect, it } from 'vitest';
import { exportDraftYaml, readDraftYaml } from '../encounter-studio/draftFile';
import { createPopulatedStudioDocument } from '../encounter-studio/fixtures/studioDocument';
import { castIdleCounts, changeCastIdle, idleForLook } from './castIdle';
import { removeRoomMonster, setRoomMonsterAppearance } from './roomDraft';
import { applyStudioActorArrange } from './studioArrange';

const merchant = 'dnd5e:npcs:kingdom:merchant-01';
const village = 'dnd5e:npcs:village:male-01';
const folded = 'dnd5e:activities:arms-folded';
const thoughtful = 'dnd5e:activities:thoughtful';
const role = {
  id: 'court',
  name: 'Nobles',
  lookRefs: [merchant, village],
  defaultActivityRef: folded,
};
function fixture() {
  const doc = createPopulatedStudioDocument();
  const draft = doc.draft;
  draft.scene.castRoles = [role];
  draft.scene.castIdleSources = {
    one: { roleId: 'court', source: 'list' },
    two: { roleId: 'court', source: 'look' },
    three: { roleId: 'court', source: 'individual' },
    four: { roleId: 'court', source: 'list' },
  };
  draft.room.monsterDeclarations = [
    'one',
    'two',
    'three',
    'four',
    'legacy',
  ].map((id, q) => ({
    id,
    ref: 'dnd5e:monsters:goblin',
    appearanceRef: id === 'four' ? village : merchant,
    ...(id === 'four' ? {} : { defaultActivityRef: folded }),
    startingCell: { location: { q, r: 0 } },
  }));
  return draft;
}
it('only updates eligible list followers on request, even when all idles match', () => {
  const draft = fixture();
  expect(castIdleCounts(draft, role.id, thoughtful)).toEqual({
    list: 1,
    look: 1,
    individual: 1,
    unsupported: 1,
  });
  const future = changeCastIdle(draft, role.id, thoughtful, false);
  expect(future.room).toBe(draft.room);
  expect(future.scene.castRoles?.[0]?.defaultActivityRef).toBe(thoughtful);
  const updated = changeCastIdle(future, role.id, thoughtful, true);
  expect(
    updated.room.monsterDeclarations.map((m) => m.defaultActivityRef)
  ).toEqual([thoughtful, folded, folded, undefined, folded]);
  expect(updated.room.monsterBindings).toBe(draft.room.monsterBindings);
  expect(
    changeCastIdle(updated, role.id, '', true).room.monsterDeclarations[0]
  ).not.toHaveProperty('defaultActivityRef');
  expect(idleForLook(role, village)).toBeUndefined();
  expect(idleForLook(role, merchant)).toBe(folded);
  expect(
    idleForLook({ ...role, lookIdles: { [merchant]: thoughtful } }, merchant)
  ).toBe(thoughtful);
});
it('protects an explicit identical choice, restores list mode and retires links', () => {
  const draft = fixture();
  const target = { kind: 'actor', id: 'one' } as const;
  const custom = applyStudioActorArrange(draft, {
    kind: 'actor-start',
    target,
    defaultActivityRef: folded,
  });
  expect(custom.scene.castIdleSources?.one?.source).toBe('individual');
  const next = changeCastIdle(custom, role.id, thoughtful, true);
  expect(next.room.monsterDeclarations[0]?.defaultActivityRef).toBe(folded);
  const restored = applyStudioActorArrange(next, {
    kind: 'actor-start',
    target,
    idleSource: 'list',
  });
  expect(restored.room.monsterDeclarations[0]?.defaultActivityRef).toBe(
    thoughtful
  );
  expect(restored.scene.castIdleSources?.one?.source).toBe('list');
  expect(
    removeRoomMonster(restored, 'one').scene.castIdleSources?.one
  ).toBeUndefined();
  expect(
    setRoomMonsterAppearance(restored, 'one', village).scene.castIdleSources
      ?.one
  ).toBeUndefined();
});
it('round trips explicit sources and collection defaults through YAML', () => {
  const doc = createPopulatedStudioDocument();
  doc.draft.scene.castRoles = [role];
  const id = doc.draft.room.monsterDeclarations[0]!.id;
  doc.draft.scene.castIdleSources = {
    [id]: { roleId: role.id, source: 'individual' },
  };
  const read = readDraftYaml(exportDraftYaml(doc, 'sources'));
  if (!read.ok) throw new Error(read.refusal);
  expect(read.draft.scene.castIdleSources).toEqual(
    doc.draft.scene.castIdleSources
  );
  expect(read.draft.scene.castRoles).toEqual([role]);
});
