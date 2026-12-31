import type { LibraryLook } from './libraryCatalog';
import { readTraits, type Traits } from './libraryVocabulary';
export type IndexFields = Traits & {
  type: string;
  names: string[];
  uses: string[];
  rooms: string[];
  condition: string;
};
export type IndexChanges = Partial<
  Record<keyof IndexFields, string | string[] | null>
>;
export interface IndexReview {
  pack: string;
  revision?: number;
  patch: Partial<IndexFields>;
  proposal: Traits;
  stale: boolean;
}
export function readReview(raw: unknown): IndexReview | undefined {
  const v = raw as Record<string, unknown> | null;
  if (
    !v ||
    typeof v.pack !== 'string' ||
    !v.pack.trim() ||
    typeof v.patch !== 'object' ||
    !v.patch ||
    Array.isArray(v.patch)
  )
    return;
  const proposal = readTraits(v.proposal);
  if (!proposal) return;
  for (const [k, x] of Object.entries(v.patch)) {
    if (k === 'type' || k === 'condition') {
      if (typeof x !== 'string') return;
    } else if (
      !['quality', 'style', 'material', 'uses', 'names', 'rooms'].includes(k) ||
      !Array.isArray(x) ||
      !x.every((y) => typeof y === 'string')
    )
      return;
  }
  return {
    pack: v.pack,
    revision:
      typeof v.revision === 'number' &&
      Number.isSafeInteger(v.revision) &&
      typeof v.stamp === 'string' &&
      /^[0-9a-f]{64}$/.test(v.stamp)
        ? v.revision
        : undefined,
    patch: v.patch,
    proposal,
    stale: v.stale === true,
  };
}
export const reviewModes = [
  'All',
  'Missing',
  'Unreviewed',
  'Corrected',
] as const;
export type ReviewMode = (typeof reviewModes)[number];
export function packCounts(rows: LibraryLook[]): [string, number][] {
  const packs = new Map<string, Set<string>>();
  for (const r of rows) {
    const name = r.review?.pack ?? 'Unassigned';
    const refs = packs.get(name) ?? new Set<string>();
    refs.add(r.entry.ref);
    packs.set(name, refs);
  }
  return [...packs]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, refs]) => [name, refs.size]);
}
export function reviewRows(
  rows: LibraryLook[],
  pack: string,
  mode: ReviewMode
) {
  return rows.filter((r) => {
    const v = r.review;
    if (pack && pack !== (v?.pack ?? 'Unassigned')) return false;
    if (mode === 'All') return true;
    if (mode === 'Corrected') return !!v && Object.keys(v.patch).length > 0;
    const fields = ['quality', 'style', 'material'] as const;
    if (mode === 'Unreviewed')
      return (
        !!v &&
        (v.stale ||
          fields.some(
            (k) => v.proposal[k].length && !Object.hasOwn(v.patch, k)
          ))
      );
    return (
      !r.assignment?.uses.length ||
      fields.some(
        (k) => !(v?.patch[k] ?? r.traits?.[k])?.length && !v?.proposal[k].length
      )
    );
  });
}
