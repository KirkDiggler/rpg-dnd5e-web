import {
  GENERATED_WORLD_ATLAS_BINDINGS as bindings,
  GENERATED_WORLD_ATLAS_MATERIALS as materials,
} from '@/generated/worldMaterialCatalog';
import { expect, it } from 'vitest';
import {
  includeSavedLooks,
  originals,
  readLibrary,
  searchLibrary,
} from './libraryCatalog';
const atlas = { bindings, materials, collections: [] };
const ref = 'dnd5e:props:fantasy-kingdom:table_fancy_01';
const alternate = {
  ref,
  overrides: [
    {
      surfaceId: 'atlas',
      materialRef: 'dnd5e:material:fantasy-kingdom:atlas_01_c',
    },
  ],
};
const raw = [
  {
    look: { ref, overrides: [] },
    image: 'photos/5-Original.png',
    option: 'Original',
    terms: 'dining',
    facts: { build: 'rough' },
  },
  {
    look: alternate,
    image: 'photos/5-01_C.png',
    option: '01_C',
    terms: 'dining',
    facts: { finish: 'clean' },
  },
];
it('keeps a saved alternate inspectable with the workshop offline', () => {
  const fallback = includeSavedLooks(originals, [alternate, alternate], atlas);
  expect(fallback).toHaveLength(originals.length + 1);
  expect(fallback.at(-1)?.look).toEqual(alternate);
  expect(fallback.at(-1)?.image).toBeUndefined();
  expect(includeSavedLooks(originals, [alternate], undefined)).toHaveLength(
    originals.length
  );
});
it('retains a matching finish, never combining facets across looks', () => {
  const rows = readLibrary(raw, atlas);
  expect(rows).toHaveLength(2);
  expect(searchLibrary(rows, 'dining', {})).toHaveLength(1);
  expect(searchLibrary(rows, 'fancy 01', { finish: 'clean' })[0].look).toEqual(
    alternate
  );
  expect(searchLibrary(rows, '01_c', {})[0].look).toEqual(alternate);
  expect(
    searchLibrary(rows, '', { finish: 'clean', build: 'rough' })
  ).toHaveLength(0);
  expect(searchLibrary(rows, 'table 04', {})).toHaveLength(0);
});
it('rejects stale and foreign picks, unsafe images and falls back to installed originals', () => {
  expect(
    readLibrary(
      [{ ...raw[0], look: { ref: 'missing', overrides: [] } }, raw[1]],
      { ...atlas, bindings: [] }
    )
  ).toHaveLength(0);
  expect(
    readLibrary([{ ...raw[0], image: 'https://elsewhere/image.png' }], atlas)[0]
      .image
  ).not.toContain('elsewhere');
  expect(
    searchLibrary(originals, 'market stall 02', {}).some(
      (r) => r.entry.label === 'Market Stall 02'
    )
  ).toBe(true);
});
