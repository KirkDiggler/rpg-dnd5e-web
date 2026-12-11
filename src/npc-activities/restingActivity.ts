import { unsupportedNpcDefault } from './activityProfile';
import type { NpcActivityProfile } from './activityTypes';

export interface RestingActivity {
  /** What to hand the body as its rest: the status's activity while it is held
   * and playable, else the authored default unchanged (empty or absent stays
   * what the body does today). */
  readonly restingRef: string | undefined;
  /** The status's activity when it is set and this body cannot play it. */
  readonly unplayableStatusRef: string | undefined;
}

/**
 * What a body rests in. A held status's activity takes the place of the
 * authored default for as long as it is set; a body that cannot play it (the
 * same test as an authored default: not in its profile, or a moving activity,
 * or no profile at all) keeps its authored rest and the status id is named so
 * the caller can say so. It reads nothing else.
 */
export function restingActivity(input: {
  readonly profile?: NpcActivityProfile;
  readonly defaultActivityRef?: string;
  readonly statusActivityRef?: string;
}): RestingActivity {
  const status = input.statusActivityRef;
  if (!status)
    return {
      restingRef: input.defaultActivityRef,
      unplayableStatusRef: undefined,
    };
  if (
    unsupportedNpcDefault({
      profile: input.profile,
      defaultActivityRef: status,
    })
  )
    return {
      restingRef: input.defaultActivityRef,
      unplayableStatusRef: status,
    };
  return { restingRef: status, unplayableStatusRef: undefined };
}
