/**
 * What a held status has left, as the server sends it (rpg-project#1859): a
 * map from a count's key to its number, `{ uses: 1 }` for Warding Flare. The
 * client keeps no table of labels for these keys. `uses` is the one count the
 * rulebook keeps today, so it reads as its bare number; any other key reads
 * as the key and the number exactly as given. Nothing here adds, caps or
 * compares a count.
 */
export interface HeldCount {
  readonly key: string;
  readonly value: number;
  /** True for `uses`: the number alone says it. */
  readonly plain: boolean;
}

const PLAIN_KEY = 'uses';

/** The counts in a stable order: `uses` first, then the rest by key. */
export function heldCounts(
  have: { readonly [key: string]: number } | undefined
): HeldCount[] {
  if (!have) return [];
  return Object.keys(have)
    .sort((a, b) =>
      a === PLAIN_KEY ? -1 : b === PLAIN_KEY ? 1 : a.localeCompare(b)
    )
    .map((key) => ({ key, value: have[key]!, plain: key === PLAIN_KEY }));
}

/** One count as text: "1" for `uses`, "charges 2" for any other key. */
export function heldCountText(count: HeldCount): string {
  return count.plain ? `${count.value}` : `${count.key} ${count.value}`;
}

/** Every count as one line, "" when the status keeps none. */
export function heldCountsText(
  have: { readonly [key: string]: number } | undefined
): string {
  return heldCounts(have).map(heldCountText).join(' · ');
}

/** The `uses` count alone, for a badge with room for one number. */
export function heldUses(
  have: { readonly [key: string]: number } | undefined
): number | undefined {
  return have?.[PLAIN_KEY];
}
