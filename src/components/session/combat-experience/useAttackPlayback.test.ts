import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  DamageComponentSchema,
  Family,
  StateKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { actStoryId } from './actStory';
import { createAttackAuthorityFixture } from './presentation.test-fixtures';
import { useAttackPlayback } from './useAttackPlayback';
import { useCombatPresentation } from './useCombatPresentation';

function setup(viewer: string, index = 0) {
  const fixture = createAttackAuthorityFixture();
  const strike = fixture.act;
  if (strike.body.case !== 'attack') throw Error();
  const attack = strike;
  strike.body.value.damageComponents.push(
    create(DamageComponentSchema, {
      roll: {
        total: 8,
        dice: [8],
        terms: [{ count: 1, dieSize: 8, faces: [8] }],
      },
    })
  );
  const fall = create(ActSchema, {
    session: strike.session,
    id: 'next',
    act: strike.act,
    family: Family.STATE,
    body: {
      case: 'state',
      value: {
        change: StateKind.DOWNED,
        party: strike.body.value.to,
        downed: { kind: 'monster' },
      },
    },
  });
  const id = actStoryId(attack, 0);
  const hook = renderHook(
    ({ paused, member }) => {
      const raw = useCombatPresentation({
        session: strike.session,
        viewerMember: member,
        memberNames: { aldric: 'Aldric' },
        memberRoles: { aldric: 'player' },
      });
      return {
        raw,
        shown: useAttackPlayback(
          index
            ? {
                ...raw,
                state: {
                  ...raw.state,
                  presentations: raw.state.presentations.map((r) => ({
                    ...r,
                    actIndex: index,
                  })),
                },
              }
            : raw,
          paused ? new Set([id]) : new Set()
        ),
      };
    },
    { initialProps: { paused: true, member: viewer } }
  );
  return { ...hook, fixture, attack, fall };
}

describe('attack release after combat pacing', () => {
  it('does not start a competing map throw before the opening trace arrives', () => {
    const { result, fixture } = setup('aldric');
    fixture.response.paused = true;
    act(() => result.current.raw.acceptAttackResponse(fixture.responseFact));
    expect(result.current.shown.active).toEqual([]);
    expect(result.current.shown.diceEvents).toHaveLength(0);
  });
  it.each(['aldric', 'witness'])(
    'protects Story, result and the map on %s while the feed advances',
    (viewer) => {
      const { result, rerender, attack, fall, fixture } = setup(viewer);
      if (viewer === 'aldric') {
        act(() =>
          result.current.raw.acceptAttackResponse(fixture.responseFact)
        );
        expect(result.current.shown.diceEvents).toEqual([]);
        expect(result.current.shown.active).toEqual([]);
      }
      act(() =>
        result.current.raw.acceptStreamActs([attack, fall], { source: 'live' })
      );
      expect(result.current.raw.state.otherStory).toHaveLength(2);
      expect(result.current.shown.active).toHaveLength(0);
      expect(result.current.shown.openExperienceIds).toEqual(new Set());
      expect(result.current.shown.story).toEqual([]);
      expect(
        result.current.shown.unresolvedAttackTargets.has('skeleton-guard')
      ).toBe(true);
      rerender({ paused: false, member: viewer });
      const d20 = result.current.shown.active[0]!;
      expect(d20.kind).toBe('attack');
      const open = new Set([d20.experienceId]);
      expect(result.current.shown.openExperienceIds).toEqual(open);
      expect(result.current.shown.diceEvents).toEqual([]);
      act(() => d20.finish('settled'));
      expect(result.current.shown.verdicts).toEqual(['Aldric · Hit']);
      expect(result.current.shown.storyExperiences.size).toBe(0);
      expect(result.current.shown.result).toBeUndefined();
      expect(result.current.shown.story).toEqual([]);
      expect(result.current.shown.liveAnnouncement).toBeNull();
      expect(
        result.current.shown.unresolvedAttackTargets.has('skeleton-guard')
      ).toBe(true);
      const damage = result.current.shown.active[0]!;
      expect(damage.kind).toBe('damage');
      expect(result.current.shown.openExperienceIds).toEqual(open);
      expect(d20.experienceId).toBeTruthy();
      expect(damage.experienceId).toBe(d20.experienceId);
      expect(d20.rollId).toBeTruthy();
      expect(damage.rollId).toBeTruthy();
      expect(damage.rollId).not.toBe(d20.rollId);
      expect(damage.id).not.toBe(d20.id);
      act(() => damage.finish('settled'));
      expect(result.current.shown.active).toHaveLength(0);
      expect(result.current.shown.openExperienceIds).toEqual(new Set());
      expect(result.current.shown.story).toHaveLength(2);
      expect(result.current.shown.storyExperiences).toEqual(
        new Map([[actStoryId(attack, 0), d20.experienceId]])
      );
      expect(result.current.shown.result?.damage).toBe(8);
      expect(result.current.shown.unresolvedAttackTargets.size).toBe(0);
      expect(result.current.shown.diceEvents).toEqual([]);
    }
  );
  it('links the released attack using its nonzero act index', () => {
    const { result, rerender, attack } = setup('witness', 1);
    rerender({ paused: false, member: 'witness' });
    act(() =>
      result.current.raw.acceptStreamActs([attack], { source: 'live' })
    );
    const experienceId = result.current.shown.active[0]!.experienceId;
    act(() => result.current.shown.active[0]!.finish('settled'));
    act(() => result.current.shown.active[0]!.finish('settled'));
    expect(result.current.shown.storyExperiences).toEqual(
      new Map([[actStoryId(attack, 1), experienceId]])
    );
  });
  it('lets another roller progress while the first roller queues a second attack', () => {
    const { result, rerender, attack } = setup('witness');
    rerender({ paused: false, member: 'witness' });
    const next = createAttackAuthorityFixture({ seq: 24n, hit: false }).act;
    const monster = createAttackAuthorityFixture({
      seq: 25n,
      attacker: 'guard',
      target: 'aldric',
      hit: false,
    }).act;
    act(() =>
      result.current.raw.acceptStreamActs([attack, next, monster], {
        source: 'live',
      })
    );
    const [first, other] = result.current.shown.active;
    expect(result.current.shown.active.map((t) => t.roller.id)).toEqual([
      'aldric',
      'guard',
    ]);
    expect(other!.experienceId).not.toBe(first!.experienceId);
    expect(result.current.shown.openExperienceIds).toEqual(
      new Set([first!.experienceId, other!.experienceId])
    );
    act(() => other!.finish('settled'));
    expect(result.current.shown.active).toEqual([first]);
    expect(result.current.shown.openExperienceIds).toEqual(
      new Set([first!.experienceId])
    );
    act(() => first!.finish('settled'));
    expect(result.current.shown.active[0]?.kind).toBe('damage');
    act(() => result.current.shown.active[0]!.finish('settled'));
    expect(result.current.shown.active[0]?.kind).toBe('attack');
    expect(result.current.shown.active[0]?.id).not.toBe(first!.id);
    expect(result.current.shown.active[0]?.experienceId).not.toBe(
      first!.experienceId
    );
  });
  it('bypasses a silent renderer for each released throw, not a walk still playing', () => {
    vi.useFakeTimers();
    try {
      const { result, rerender, attack } = setup('witness');
      act(() =>
        result.current.raw.acceptStreamActs([attack], { source: 'live' })
      );
      act(() => vi.runAllTimers());
      expect(result.current.shown.story).toEqual([]);
      rerender({ paused: false, member: 'witness' });
      act(() => vi.runOnlyPendingTimers());
      expect(result.current.shown.active[0]?.kind).toBe('damage');
      act(() => vi.runOnlyPendingTimers());
      expect(result.current.shown.result?.damage).toBe(8);
    } finally {
      vi.useRealTimers();
    }
  });
  it('never stages catch-up or a previous seat’s completion', () => {
    const { result, rerender, attack } = setup('witness');
    rerender({ paused: false, member: 'witness' });
    act(() =>
      result.current.raw.acceptStreamActs([attack], { source: 'live' })
    );
    const stale = result.current.shown.active[0]!;
    rerender({ paused: false, member: 'other' });
    act(() => stale.finish('settled'));
    expect(result.current.shown.active).toEqual([]);
    act(() =>
      result.current.raw.acceptStreamActs([attack], { source: 'catchup' })
    );
    expect(result.current.shown.active).toEqual([]);
    expect(result.current.shown.result?.damage).toBe(8);
    expect(result.current.shown.storyExperiences.size).toBe(0);
  });
});
