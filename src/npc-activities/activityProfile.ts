import {
  NPC_ACTIVITY_PROFILES,
  resolveNpcAppearance,
} from '@/generated/npcAppearanceCatalog';
import type { NpcActivityProfile } from './activityTypes';

/** Empty retains provider/legacy default semantics; explicit unsupported values do not. */
export function unsupportedNpcDefault(input: {
  profile?: NpcActivityProfile;
  defaultActivityRef?: string;
}): boolean {
  const ref = input.defaultActivityRef;
  if (!ref) return false;
  const activity =
    input.profile && Object.hasOwn(input.profile.activities, ref)
      ? input.profile.activities[ref]
      : undefined;
  return !activity || activity.moving;
}

/** Exact published support, not a guess from appearance names or bone count. */
export function npcActivityProfile(input: {
  readonly appearanceRef?: string;
}): NpcActivityProfile | undefined {
  const ref = input.appearanceRef;
  if (!ref) return undefined;
  const legacy = NPC_ACTIVITY_PROFILES.find((profile) =>
    profile.appearances.some((body) => body.assetRef === ref)
  );
  if (legacy) return legacy;
  const look = resolveNpcAppearance(ref);
  return (
    look &&
    NPC_ACTIVITY_PROFILES.find(
      (profile) =>
        profile.jointCount === look.jointCount &&
        profile.standingHashes?.includes(look.standingSha256)
    )
  );
}
