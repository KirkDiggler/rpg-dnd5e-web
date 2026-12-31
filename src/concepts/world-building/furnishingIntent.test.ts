import { expect, it } from 'vitest';
import { readIntent, setIntent } from './furnishingIntent';
import { originals } from './libraryCatalog';
import { createRegion, removeRegion, renameRegion } from './regionEdits';
import { setPalette } from './regionPalette';
import { suggestForRegion } from './regionSuggestions';
import { createRoomDraft } from './roomDraft';
import { createEmptyScene } from './sceneState';
import {
  decodeSingleRoomDungeon,
  encodeSingleRoomDungeon,
} from './singleRoomDungeon';
const military = { purposes: ['bedroom'], styles: ['military'] };
const prop = (name: string, type: string, style: string) => ({
  ...originals.find((x) => x.entry.label === name)!,
  assignment: {
    version: 1 as const,
    type,
    names: [type],
    uses: [],
    alternatives: [],
  },
  traits: { quality: [], style: [style], material: [] },
});
// Keep the two style fixtures independent of the unpublished barracks batch.
const bunk = prop('Bed 07', 'bed', 'Military'),
  canopy = prop('Bed 01', 'bed', 'Royal'),
  desk = prop('Elven Desk 01', 'desk', 'Scholarly');
it('follows a stable region through rename and dungeon save, independently of the palette', () => {
  const d = createRegion(
    createRoomDraft(createEmptyScene('scene'), 'site'),
    'hall',
    'Hall'
  );
  const intent = {
    purposes: ['bedroom', 'private-office', 'future'],
    styles: ['military', 'royal'],
  };
  const change = setIntent(setPalette(d, 'hall', [bunk.look]), 'hall', intent);
  intent.styles.pop();
  const next = decodeSingleRoomDungeon(
    encodeSingleRoomDungeon({
      key: 'site',
      draft: renameRegion(change, 'hall', 'Watch'),
    })
  ).draft;
  expect(next.scene.regionPresentation?.hall).toMatchObject({
    propPalette: [bunk.look],
    furnishingIntent: {
      purposes: intent.purposes,
      styles: ['military', 'royal'],
    },
  });
  expect(next.scene.items).toEqual([]);
  expect(d.scene.regionPresentation?.hall).toBeUndefined();
  expect(
    removeRegion(next, 'hall').scene.regionPresentation?.hall
  ).toBeUndefined();
  expect(
    setIntent(next, 'hall', { purposes: [], styles: [] }).scene
      .regionPresentation?.hall
  ).toEqual({ propPalette: [bunk.look] });
  expect(() => setIntent(d, 'missing', military)).toThrow();
  for (const value of [
    null,
    { purposes: 'bedroom', styles: [] },
    { ...military, styles: ['royal', 'royal'] },
    { ...military, purposes: [42] },
  ])
    expect(() => readIntent(value, 'test')).toThrow();
});
it('ranks empty rooms without a selected prop and balances a second purpose', () => {
  const rows = [bunk, canopy, desk];
  const run = (intent = military) =>
    suggestForRegion(rows, intent, {}, [], []).results;
  expect(run()[0]).toBe(bunk);
  expect(run({ ...military, styles: ['royal'] })[0]).toBe(canopy);
  expect(
    run({ ...military, purposes: ['bedroom', 'private-office'] }).slice(0, 2)
  ).toContain(desk);
  expect(run({ purposes: ['future'], styles: [] })).toEqual([]);
  expect(run({ purposes: [], styles: ['scholarly'] })).toEqual([desk]);
});
it('respects exact eligible finishes, distinguishes palette from placed, and never duplicates refs', () => {
  const alt = {
    ...bunk,
    key: 'alt',
    option: '02_B',
    traits: { ...bunk.traits, material: ['Wood'] },
  };
  const rows = [bunk, alt, canopy];
  const run = (filters = {}, palette: string[] = [], placed: string[] = []) =>
    suggestForRegion(rows, military, filters, palette, placed).results;
  expect(run({}, ['alt'])[0]).toBe(alt);
  expect(run({ material: 'Wood' })).toEqual([alt]);
  expect(run({ material: 'Wood', style: 'Royal' })).toEqual([]);
  expect(run({}, [], [bunk.entry.ref])[0]).toBe(canopy);
  expect(run().filter((r) => r.entry.ref === bunk.entry.ref)).toHaveLength(1);
});
it('keeps every relevant prop beyond the first page searchable and counted', () => {
  const rows = Array.from({ length: 64 }, (_, i) => ({
    ...bunk,
    key: `bed-${i}`,
    entry: { ...bunk.entry, ref: `bed-${i}`, label: `Bunk ${i}` },
  }));
  const all = suggestForRegion(rows, military, {}, [], []);
  expect(all.results).toHaveLength(64);
  expect(all.counts.type.get('bed')).toBe(64);
  const found = suggestForRegion(rows, military, {}, [], [], 'Bunk 63');
  expect(found.results.map((r) => r.key)).toEqual(['bed-63']);
  expect(found.counts.type.get('bed')).toBe(1);
});
