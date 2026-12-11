import { NPC_ACTIVITY_PROFILES } from '@/generated/npcAppearanceCatalog';
import { describe, expect, it } from 'vitest';
import type { NpcActivityProfile } from './activityTypes';
import { restingActivity } from './restingActivity';

const profile = NPC_ACTIVITY_PROFILES[0];
const drunk = 'dnd5e:activities:drunken-sway';
const thoughtful = 'dnd5e:activities:thoughtful';
// A built profile that lacks the status's id, as no published profile does.
const withoutDrunk: NpcActivityProfile = {
  ...profile,
  activities: Object.fromEntries(
    Object.entries(profile.activities).filter(([ref]) => ref !== drunk)
  ),
};

describe('what a body rests in', () => {
  it('rests in a playable status activity in place of the authored default', () => {
    expect(
      restingActivity({
        profile,
        defaultActivityRef: thoughtful,
        statusActivityRef: drunk,
      })
    ).toEqual({ restingRef: drunk, unplayableStatusRef: undefined });
  });

  it('rests in a playable status activity when no default is authored', () => {
    expect(restingActivity({ profile, statusActivityRef: drunk })).toEqual({
      restingRef: drunk,
      unplayableStatusRef: undefined,
    });
  });

  it('returns to the authored default when the status is empty', () => {
    // The same body, the same default: only the status differs, so the first
    // answer proves the status was read before the second is trusted.
    expect(
      restingActivity({
        profile,
        defaultActivityRef: thoughtful,
        statusActivityRef: drunk,
      }).restingRef
    ).toBe(drunk);
    expect(
      restingActivity({
        profile,
        defaultActivityRef: thoughtful,
        statusActivityRef: '',
      })
    ).toEqual({ restingRef: thoughtful, unplayableStatusRef: undefined });
  });

  it('hands on what the body does today when neither is set', () => {
    // The same body with a status set answers with it, so the empty answer
    // below is the function reading both inputs and finding neither.
    expect(restingActivity({ profile, statusActivityRef: drunk })).toEqual({
      restingRef: drunk,
      unplayableStatusRef: undefined,
    });
    expect(restingActivity({ profile })).toEqual({
      restingRef: undefined,
      unplayableStatusRef: undefined,
    });
    expect(
      restingActivity({
        profile,
        defaultActivityRef: '',
        statusActivityRef: '',
      })
    ).toEqual({ restingRef: '', unplayableStatusRef: undefined });
  });

  it('keeps the authored default and names a status the profile does not list', () => {
    expect(
      restingActivity({
        profile: withoutDrunk,
        defaultActivityRef: thoughtful,
        statusActivityRef: drunk,
      })
    ).toEqual({ restingRef: thoughtful, unplayableStatusRef: drunk });
  });

  it('keeps the authored default and names a status that is a moving activity', () => {
    expect(
      restingActivity({
        profile,
        defaultActivityRef: thoughtful,
        statusActivityRef: profile.walkActivityRef,
      })
    ).toEqual({
      restingRef: thoughtful,
      unplayableStatusRef: profile.walkActivityRef,
    });
  });

  it('keeps no default and names the status when the body has no profile', () => {
    expect(restingActivity({ statusActivityRef: drunk })).toEqual({
      restingRef: undefined,
      unplayableStatusRef: drunk,
    });
    expect(
      restingActivity({
        defaultActivityRef: thoughtful,
        statusActivityRef: drunk,
      })
    ).toEqual({ restingRef: thoughtful, unplayableStatusRef: drunk });
  });
});
