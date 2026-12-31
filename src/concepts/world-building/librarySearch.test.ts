import { expect, it } from 'vitest';
import {
  originals,
  readLibrary,
  searchLibrary,
  searchWithCounts,
} from './libraryCatalog';
const get = (label: string) => originals.find((x) => x.entry.label === label)!;
const direct = get('Elven Bedside Table 01');
const side = get('Side Table 02');
const names = ['nightstand', 'night stand', 'bedside table'];
const uses = ['bedside surface'];
const assignment = {
  version: 1,
  type: 'side table',
  names: ['side table'],
  uses,
  alternatives: [{ phrases: names, reason: uses[0] }],
};
const raw = (r: typeof side, a: unknown) => ({
  look: r.look,
  option: 'Original',
  sha: r.entry.source === 'generated' ? r.entry.asset.glbSha256 : '',
  assignment: a,
});
const fixtures = [
  raw(side, assignment),
  raw(direct, {
    ...assignment,
    names,
    type: 'bedside table',
    alternatives: [],
  }),
];
const rows = readLibrary(fixtures);
it('allows name-derived terms for installed legacy labels, not changed labels or visual claims', () => {
  const old = originals.find((x) => x.entry.source === 'legacy')!;
  const record = {
    ...raw(old, assignment),
    catalogLabel: old.entry.label,
    traits: { quality: ['Simple'], style: [], material: [] },
  };
  expect(readLibrary([record])[0].assignment?.type).toBe(assignment.type);
  expect(readLibrary([record])[0].traits).toBeUndefined();
  expect(
    readLibrary([{ ...record, catalogLabel: 'wrong' }])[0].assignment
  ).toBeUndefined();
});
it('finds a complete use phrase but does not turn a word in a use into a synonym', () => {
  expect(searchLibrary(rows, 'bedside surface', {})).toHaveLength(2);
  expect(searchLibrary(rows, 'bedside surface 02', {})[0].key).toBe(side.key);
  expect(searchLibrary(rows, 'surface', {})).toHaveLength(0);
});
it('counts distinct props per choice with other groups and the query applied', () => {
  const simple = {
    ...rows[0],
    traits: { quality: ['Simple'], style: ['Rustic'], material: ['Wood'] },
    facts: { condition: 'damage' },
  };
  const alternate = {
    ...simple,
    key: 'other',
    traits: { ...simple.traits, material: ['Metal'] },
    facts: { condition: 'wear' },
  };
  const fine = {
    ...rows[1],
    traits: { quality: ['Fine'], style: ['Royal'], material: ['Wood'] },
  };
  const sample = [simple, { ...simple, key: 'duplicate' }, alternate, fine];
  const { results, counts } = searchWithCounts(sample, 'nightstand', {
    quality: 'Simple',
    material: 'Wood',
  });
  expect(results.map((r) => r.key)).toEqual([simple.key]);
  expect(counts.quality.get('Simple')).toBe(1);
  expect(counts.quality.get('Fine')).toBe(1);
  expect(counts.material.get('Metal')).toBe(1);
  expect(counts.condition.get('damage')).toBe(1);
  expect(counts.condition.get('wear')).toBe(0);
  expect(counts.type.get('side table')).toBe(1);
  expect(counts.use.get('bedside surface')).toBe(1);
  expect(
    searchWithCounts(sample, 'nightstand 02', {}).counts.quality.get('Fine')
  ).toBe(0);
  expect(
    searchLibrary(sample, '', {
      type: 'bedside table|side table',
      use: 'storage|bedside surface',
    })
  ).toHaveLength(2);
  expect(searchLibrary(sample, '', { condition: 'damage|wear' })).toHaveLength(
    1
  );
  expect(
    searchWithCounts(sample, '', { width: '50' }).counts.type.get(
      'bedside table'
    )
  ).toBe(0);
});
it('combines choices within a chip group and intersects groups on the same appearance', () => {
  const sample = readLibrary([
    {
      ...fixtures[0],
      traits: {
        quality: ['Simple'],
        style: ['Rustic', 'Military'],
        material: ['Wood'],
      },
    },
    {
      ...fixtures[1],
      traits: {
        quality: ['Fine'],
        style: ['Royal'],
        material: ['Wood', 'Metal'],
      },
    },
  ]);
  const find = (filters: Record<string, string>) =>
    searchLibrary(sample, 'nightstand', filters).map((r) => r.key);
  expect(find({ material: 'Wood' })).toEqual([direct.key, side.key]);
  expect(find({ quality: 'Simple', material: 'Wood' })).toEqual([side.key]);
  expect(find({ quality: 'Simple|Fine', material: 'Wood' })).toEqual([
    direct.key,
    side.key,
  ]);
  expect(find({ style: 'Military|Wild', material: 'Wood' })).toEqual([
    side.key,
  ]);
  expect(find({ quality: 'Simple', material: 'Metal' })).toEqual([]);
  expect(searchLibrary(rows, 'nightstand', { quality: 'Simple' })).toEqual([]);
  const looks = [
    sample[0],
    {
      ...sample[0],
      key: 'painted',
      traits: { quality: ['Fine'], style: ['Royal'], material: ['Metal'] },
    },
  ];
  expect(
    searchLibrary(looks, '', { quality: 'Simple', material: 'Metal' })
  ).toHaveLength(0);
  expect(
    searchLibrary(looks, '', { quality: 'Fine', material: 'Metal' })[0].key
  ).toBe('painted');
});
it.each(names)('separates exact meaning and suggested use for %s', (q) => {
  const found = searchLibrary(rows, q, {});
  expect(found.map((x) => x.entry.label)).toEqual([
    'Elven Bedside Table 01',
    'Side Table 02',
  ]);
  expect(found.map((x) => x.group)).toEqual([
    'Direct matches',
    'Suggested alternatives',
  ]);
  expect(found[1].reason).toContain('bedside surface');
});
it('honors mandatory filters, including 60 cm rounding and remaining search terms', () => {
  expect(
    searchLibrary(rows, 'night stand', { type: 'bedside table' }).map(
      (x) => x.key
    )
  ).toEqual([direct.key]);
  expect(searchLibrary(rows, 'nightstand', { use: uses[0] })).toHaveLength(2);
  expect(
    searchLibrary(rows, 'nightstand', { width: '60' }).map((x) => x.key)
  ).toEqual([side.key]);
  expect(searchLibrary(rows, 'nightstand', { width: '59' })).toHaveLength(0);
  expect(searchLibrary(rows, 'nightstand 02', {})[0].key).toBe(side.key);
  expect(searchLibrary(rows, 'nightstand blue', {})).toHaveLength(0);
  expect(searchLibrary(rows, 'night', {})).toHaveLength(0);
  expect(searchLibrary(rows, 'stand', {})).toHaveLength(0);
});
it('keeps a later direct look instead of a substitute and does not mix appearances', () => {
  const candidates = [
    { ...rows[0], facts: { finish: 'rough' } },
    {
      ...rows[0],
      key: 'second',
      terms: 'nightstand',
      facts: { finish: 'clean' },
    },
  ];
  expect(searchLibrary(candidates, 'nightstand', {}).map((r) => r.key)).toEqual(
    ['second']
  );
  expect(
    searchLibrary(candidates, 'nightstand', { finish: 'rough' })[0].group
  ).toBe('Suggested alternatives');
});
it('ignores malformed or missing enrichment and keeps literal search intact', () => {
  const fallback = readLibrary([
    raw(side, { ...assignment, uses: [false] }),
    raw(direct, null),
  ]);
  expect(searchLibrary(fallback, 'nightstand', {})).toHaveLength(0);
  expect(searchLibrary(fallback, side.entry.ref, {})[0].key).toBe(side.key);
  expect(searchLibrary(fallback, '', {}).every((x) => !x.group)).toBe(true);
  expect(
    searchLibrary(
      readLibrary([{ ...fixtures[0], sha: 'wrong' }]),
      'nightstand',
      {}
    )
  ).toHaveLength(0);
});
