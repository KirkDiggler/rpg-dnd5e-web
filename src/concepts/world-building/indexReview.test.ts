import { expect, it } from 'vitest';
import { packCounts, readReview, reviewRows } from './indexReview';
import { originals, searchLibrary } from './libraryCatalog';
import { suggestForRegion } from './regionSuggestions';
const make = (pack: string, patch: Record<string, string[]> = {}) =>
  readReview({
    pack,
    stamp: 'a'.repeat(64),
    revision: 1,
    sha: 'b'.repeat(64),
    patch,
    proposal: { quality: ['Fine'], material: [], style: ['Royal'] },
  })!;
const a = {
  ...originals[0],
  review: make('Village'),
  assignment: {
    version: 1 as const,
    type: 'accent',
    names: ['accent'],
    uses: [],
    alternatives: [],
  },
};
const b = {
  ...a,
  key: 'b',
  review: make('Village', { material: ['Stone'], rooms: ['library'] }),
};
const c = { ...originals[1], review: make('Farm') };
it('counts installed refs once per pack, including missing and unassigned entries', () => {
  const rows = [a, b, c];
  expect(packCounts(rows)).toEqual([
    ['Farm', 1],
    ['Village', 1],
  ]);
  expect(reviewRows(rows, 'Farm', 'Missing')).toEqual([c]);
  expect(reviewRows(rows, 'Village', 'Corrected')).toEqual([b]);
  expect(reviewRows(rows, 'Village', 'Unreviewed')).toContain(a);
  expect(readReview({ pack: 3 })).toBeUndefined();
  expect(
    searchLibrary(reviewRows(rows, 'Village', 'All'), '', {})
  ).toHaveLength(1);
});
it('uses explicit room corrections without enabling unreviewed proposals', () => {
  const run = (purpose: string) =>
    suggestForRegion([b], { purposes: [purpose], styles: [] }, {}, [], [])
      .results;
  expect(run('library')).toEqual([b]);
  expect(run('bedroom')).toEqual([]);
  expect(searchLibrary([b], '', { style: 'Royal' })).toHaveLength(0);
});
