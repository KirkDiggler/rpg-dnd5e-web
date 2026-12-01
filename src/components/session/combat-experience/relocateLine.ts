/**
 * relocateLine — the words for a member set down somewhere without walking.
 *
 * THE MESSAGE DECIDES, THE CLIENT ONLY WORDS IT. A `RelocateAct` carries only
 * the end this viewer perceived:
 *
 * - the viewer's own character (mover == viewer, never keyed on `words`):
 *   the authored `words` verbatim, "You are taken to the cells.";
 * - someone else's: the `cause` worded by a small table, with a generic
 *   fallback. LEFT never names, or hints at, a destination: no `to` is ever
 *   read for it, even if a server sent one.
 */
import {
  RelocateEnd,
  type Party,
  type RelocateAct,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';

/** Sentences by cause ref, per end; `{name}` is the mover. */
const CAUSE_SENTENCES: Readonly<
  Record<string, Readonly<Record<'left' | 'arrived' | 'both', string>>>
> = {
  // A line's own way through (rpg-project#958, encounter passage.go
  // `relocateCause`): the tunnel names no place, and neither does this.
  'dnd5e:consequences:relocate': {
    left: '{name} slips away.',
    arrived: '{name} appears.',
    both: '{name} slips away.',
  },
};

/** The generic wording for a cause the table does not know. */
const FALLBACK = {
  left: '{name} is led away.',
  arrived: '{name} is brought in.',
  both: '{name} is led away.',
} as const;

/** The log row's tag: every way of being set down is "Moved". */
export function relocateEyebrow(): string {
  return 'Moved';
}

/** Which end this viewer saw, as the table's key. */
function endKey(end: RelocateEnd): 'left' | 'arrived' | 'both' {
  switch (end) {
    case RelocateEnd.LEFT:
      return 'left';
    case RelocateEnd.ARRIVED:
      return 'arrived';
    default:
      return 'both';
  }
}

/** Whether a relocation is the viewer's own character's (the cut plays). */
export function isOwnRelocation(
  relocate: RelocateAct,
  viewer: string
): boolean {
  return Boolean(viewer) && relocate.mover?.id === viewer;
}

/**
 * The one line a viewer reads for a relocation. `name` is the reader's name
 * for a party (the describer's `partyName`).
 */
export function relocateSentence(
  relocate: RelocateAct,
  viewer: string,
  name: (party: Party | undefined) => string
): string {
  if (isOwnRelocation(relocate, viewer))
    return relocate.words || 'You are led away.';
  const table = CAUSE_SENTENCES[relocate.cause] ?? FALLBACK;
  const who = name(relocate.mover) || 'Someone';
  return table[endKey(relocate.end)].replace('{name}', who);
}
