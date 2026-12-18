import { expect, it } from 'vitest';
import { createRegion, removeRegion, renameRegion } from './regionEdits';
import { applyLook, mergeLooks, readLooks, setPalette } from './regionPalette';
import { createRoomDraft } from './roomDraft';
import { addProp, createEmptyScene } from './sceneState';
import {
  decodeSingleRoomDungeon,
  encodeSingleRoomDungeon,
} from './singleRoomDungeon';
const ref = 'dnd5e:props:fantasy-kingdom:table_fancy_01';
const original = { ref, overrides: [] };
const look = {
  ref,
  overrides: [
    {
      surfaceId: 'atlas',
      materialRef: 'dnd5e:material:fantasy-kingdom:atlas_01_c',
    },
  ],
};
it('round trips two finishes, leaves an old site alone, and follows region identity', () => {
  const draft = createRegion(
    createRoomDraft(createEmptyScene('scene'), 'site'),
    'hall',
    'Hall'
  );
  const save = (d: typeof draft) =>
    encodeSingleRoomDungeon({ key: 'site', draft: d });
  expect(save(draft)).not.toContain('propPalette');
  const changed = setPalette(
    draft,
    'hall',
    mergeLooks([original], [look, original])
  );
  expect(draft.scene.regionPresentation?.hall).toBeUndefined();
  const next = decodeSingleRoomDungeon(
    save(renameRegion(changed, 'hall', 'Ballroom'))
  ).draft;
  expect(next.scene.regionPresentation?.hall.propPalette).toEqual([
    original,
    look,
  ]);
  expect(next.scene.items).toEqual([]);
  expect(
    removeRegion(next, 'hall').scene.regionPresentation?.hall
  ).toBeUndefined();
  expect(
    setPalette(next, 'hall', []).scene.regionPresentation?.hall
  ).toBeUndefined();
  expect(() => setPalette(next, 'gone', [look])).toThrow();
  expect(() => readLooks([{ ref, overrides: [{}] }])).toThrow();
  expect(() =>
    decodeSingleRoomDungeon(
      save(next).replace('surfaceId: atlas', 'surfaceId: false')
    )
  ).toThrow();
});
it('places independent overrides only on new props', () => {
  const scene = ['old', 'a', 'b'].reduce(
    (s, id) => addProp(s, ref, { x: 0, y: 0, z: 0, rotationY: 0 }, id),
    createEmptyScene('scene')
  );
  const placed = applyLook(scene, ['a', 'b'], look);
  expect(placed.items.map((i) => i.materialOverrides)).toEqual([
    undefined,
    look.overrides,
    look.overrides,
  ]);
  expect(placed.items[1].materialOverrides).not.toBe(
    placed.items[2].materialOverrides
  );
  expect(scene.items[1].materialOverrides).toBeUndefined();
  expect(applyLook(scene, ['a'], original)).toBe(scene);
});
