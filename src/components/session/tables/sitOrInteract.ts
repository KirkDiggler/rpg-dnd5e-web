/**
 * A click on a world creature who also holds a guard seat at a table. Sit
 * must never take a verb away: the creature's own interact (a trade, a
 * talk) is tried first, and the viewer sits only when it offers nothing.
 * A refused or empty interact falls to Sit, whose own refusal (out of
 * reach and the rest) is what the player reads.
 */
export async function sitOrInteract(deps: {
  interact: () => Promise<boolean>;
  sit: () => void;
}): Promise<'interacted' | 'sat'> {
  let offered = false;
  try {
    offered = await deps.interact();
  } catch {
    offered = false;
  }
  if (offered) return 'interacted';
  deps.sit();
  return 'sat';
}
