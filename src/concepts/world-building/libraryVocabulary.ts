import type { LibraryLook } from './libraryCatalog';

export interface Assignment {
  version: 1;
  type: string;
  names: string[];
  uses: string[];
  alternatives: { phrases: string[]; reason: string }[];
}
function phrase(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 80 && v.trim().length > 0;
}
function list(v: unknown): v is string[] {
  return Array.isArray(v) && v.length <= 32 && v.every(phrase);
}
export const traitKeys = ['quality', 'style', 'material'] as const;
export type Traits = Record<(typeof traitKeys)[number], string[]>;
export function readTraits(value: unknown): Traits | undefined {
  const t = value as Partial<Traits> | null;
  if (!t || !list(t.quality) || !list(t.style) || !list(t.material)) return;
  if ([...t.quality, ...t.style, ...t.material].some((v) => v.includes('|')))
    return;
  return { quality: t.quality, style: t.style, material: t.material };
}
export function readAssignment(value: unknown): Assignment | undefined {
  const a = value as Partial<Assignment> | null;
  if (
    a?.version !== 1 ||
    !phrase(a.type) ||
    !list(a.names) ||
    !list(a.uses) ||
    !Array.isArray(a.alternatives) ||
    a.alternatives.length > 32
  )
    return;
  const uses = a.uses;
  if (
    !a.alternatives.every(
      (r) => list(r?.phrases) && phrase(r.reason) && uses.includes(r.reason)
    )
  )
    return;
  return {
    version: 1,
    type: a.type,
    names: a.names,
    uses,
    alternatives: a.alternatives,
  };
}
export function widthCm(row: LibraryLook) {
  return row.entry.source === 'generated'
    ? Math.round(row.entry.asset.boundsMeters[0] * 1000) / 10
    : undefined;
}
export function matchesPhrase(
  words: string[],
  phrases: string[],
  literal: (word: string) => boolean
) {
  return phrases.some((phrase) => {
    const tokens = phrase.trim().toLowerCase().split(/\s+/);
    return words.some(
      (word, i) =>
        word === tokens[0] &&
        tokens.every((t, j) => words[i + j] === t) &&
        words.every((w, n) => (n >= i && n < i + tokens.length) || literal(w))
    );
  });
}
