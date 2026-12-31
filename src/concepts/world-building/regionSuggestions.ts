import type { FurnishingIntent } from './furnishingIntent';
import { searchWithCounts, type LibraryLook } from './libraryCatalog';
import { regionsAtCell } from './regionAtCell';
import type { RoomDraft } from './roomDraft';
import { cellAtWorldPoint } from './workspaceGeometry';

// Trial role priorities, not required furniture or support declarations.
const purposes: Record<string, string[]> = {
  bedroom: [
    'bed',
    'bedside table',
    'side table',
    'wardrobe',
    'chest',
    'lighting',
    'dresser',
    'bedding',
    'textile',
    'drawers',
    'seating',
  ],
  barracks: [
    'bed',
    'chest',
    'weapon rack',
    'seating',
    'lighting',
    'side table',
    'wardrobe',
    'bedding',
    'training gear',
    'bedroll',
  ],
  'private-office': [
    'desk',
    'seating',
    'writing supplies',
    'lighting',
    'shelving',
    'book',
    'reading stand',
    'side table',
    'textile',
  ],
  library: [
    'shelving',
    'book',
    'reading stand',
    'seating',
    'lighting',
    'desk',
    'writing supplies',
    'textile',
  ],
};
export const intentChoices = {
  purposes: Object.keys(purposes),
  styles: [
    'military',
    'royal',
    'rustic',
    'scholarly',
    'arcane',
    'wild',
    'industrial',
    'religious',
  ],
};
export const displayIntent = (id: string) =>
  id.replaceAll('-', ' ').replace(/^./, (x) => x.toUpperCase());
export function placedRefs(draft: RoomDraft, id: string) {
  return draft.scene.items.flatMap((item) => {
    const cell = cellAtWorldPoint(item.transform);
    return cell && regionsAtCell({ draft, cell }).some((r) => r.id === id)
      ? [item.assetRef]
      : [];
  });
}
export function suggestForRegion(
  rows: LibraryLook[],
  intent: FurnishingIntent,
  filters: Record<string, string>,
  palette: string[],
  placed: string[],
  query = ''
) {
  const rooms = intent.purposes
    .filter((p) => Object.hasOwn(purposes, p))
    .sort();
  const styles = intent.styles.filter((s) => intentChoices.styles.includes(s));
  const explanations = new Map<string, string>();
  if (!rooms.length && !styles.length)
    return { ...searchWithCounts([], query, filters), explanations };
  const military = styles.includes('military');
  const lists = rooms.map((p) => ({
    p,
    types: p === 'bedroom' && military ? purposes.barracks : purposes[p],
  }));
  const placedSet = new Set(placed),
    saved = new Set(palette);
  const present = new Set(
    rows
      .filter((r) => placedSet.has(r.entry.ref))
      .map((r) => r.assignment?.type)
  );
  const ranked: { row: LibraryLook; score: number }[] = [];
  for (const row of rows) {
    const type = row.assignment?.type;
    const roomsOverride = row.review?.patch.rooms;
    if (!type || (type === 'component' && !roomsOverride?.length)) continue;
    const matches = lists
      .map(({ p, types }) => ({
        p,
        priority: roomsOverride
          ? roomsOverride.includes(p)
            ? 0
            : -1
          : types.indexOf(type),
      }))
      .filter((x) => x.priority >= 0)
      .sort((a, b) => a.priority - b.priority);
    const style = row.traits?.style.find((s) =>
      styles.includes(s.toLowerCase())
    );
    if (rooms.length ? !matches.length : !style) continue;
    const label = row.entry.label;
    const priority = matches[0]?.priority ?? 0;
    const appropriate =
      (type === 'bed' &&
        ((/\bbunk\b/i.test(label) &&
          (military || rooms.includes('barracks'))) ||
          (/canopy/i.test(label) && styles.includes('royal')))) ||
      (type === 'seating' && /stool/i.test(label) && military);
    const score =
      100 -
      priority * 5 +
      (style ? 12 : 0) +
      (appropriate ? 6 : 0) +
      (saved.has(row.key) ? 9 : 0) -
      (placedSet.has(row.entry.ref) ? 32 : 0) -
      (present.has(type) ? 8 : 0);
    const reason = [
      matches[0] && displayIntent(matches[0].p),
      matches[0] && roomsOverride && 'Your choice',
      style,
      saved.has(row.key) && 'In palette',
      placedSet.has(row.entry.ref) && 'Already placed',
    ]
      .filter(Boolean)
      .join(' · ');
    explanations.set(row.key, reason);
    ranked.push({ row, score });
  }
  // Keep every finish until strict filters and direct/alternative search have run.
  ranked.sort(
    (a, b) =>
      b.score - a.score || a.row.entry.label.localeCompare(b.row.entry.label)
  );
  const { results, counts } = searchWithCounts(
    ranked.map((x) => x.row),
    query,
    filters
  );
  // Show the strongest example of each type first within each search group.
  const seen = new Set<string>();
  const groups = new Map<
    string,
    { first: typeof results; rest: typeof results }
  >();
  for (const hit of results) {
    const group = hit.group ?? '';
    const bucket = groups.get(group) ?? { first: [], rest: [] };
    const type = `${group}:${hit.assignment?.type}`;
    (seen.has(type) ? bucket.rest : bucket.first).push(hit);
    seen.add(type);
    groups.set(group, bucket);
  }
  return {
    results: [...groups.values()].flatMap((g) => [...g.first, ...g.rest]),
    counts,
    explanations,
  };
}
