import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  DamageComponentSchema,
  Family,
  PartyKind,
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
        memberRoles: { aldric: 'player', guard: 'monster' },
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

function save(session: string, id: string, saver: string, total: number) {
  return create(ActSchema, {
    session,
    id,
    act: `save:${id}`,
    family: Family.ACT,
    verb: 'save',
    body: {
      case: 'save',
      value: {
        saver: { kind: PartyKind.MEMBER, id: saver },
        ability: 'Dexterity',
        source: { name: 'Flame' },
        roll: {
          dice: [15, 3],
          total,
          against: 14,
          beaten: true,
          terms: [
            {
              dieSize: 20,
              count: 1,
              rolled: [4, 15],
              keptIndices: [1],
              faces: [15],
            },
            {
              dieSize: 4,
              count: 1,
              rolled: [3],
              faces: [3],
              sourceName: 'Bless',
              sourceId: 'friend',
            },
          ],
        },
      },
    },
  });
}

describe('standalone save release', () => {
  it('holds a subsequent status ending for that saver and cause, not preceding or unrelated state rows', () => {
    const { result, attack } = setup('witness');
    const saved = save(attack.session, 'check', 'aldric', 21);
    const end = (id: string, who: string, cause = saved.act) =>
      create(ActSchema, {
        session: attack.session,
        id,
        act: cause,
        family: Family.STATE,
        body: {
          case: 'state',
          value: {
            party: { kind: PartyKind.MEMBER, id: who },
            change: StateKind.CONDITION_REMOVED,
            condition: { name: 'Frightened', reason: 'saved' },
          },
        },
      });
    const before = end('before', 'aldric'),
      other = end('other', 'guard'),
      unrelated = end('unrelated', 'aldric', 'another'),
      after = end('after', 'aldric');
    act(() =>
      result.current.raw.acceptStreamActs(
        [before, saved, other, unrelated, after],
        { source: 'live' }
      )
    );
    const ids = () => result.current.shown.story.map((row) => row.id);
    expect(ids()).toEqual([
      actStoryId(before, 0),
      actStoryId(other, 2),
      actStoryId(unrelated, 3),
    ]);
    expect(result.current.shown.liveAnnouncement).toBeNull();
    act(() => result.current.shown.active[0].finish('settled'));
    expect(ids()).toContain(actStoryId(after, 4));
  });
  it('waits for the cursor, then releases even if the renderer disappears', () => {
    vi.useFakeTimers();
    try {
      const { result, attack, rerender } = setup('witness');
      const s = save(attack.session, attack.id, 'aldric', 21);
      act(() => result.current.raw.acceptStreamActs([s], { source: 'live' }));
      act(() => vi.advanceTimersByTime(31000));
      expect(result.current.shown.active).toEqual([]);
      expect(result.current.shown.story).toEqual([]);
      rerender({ paused: false, member: 'witness' });
      expect(result.current.shown.active[0]?.kind).toBe('save');
      act(() => vi.advanceTimersByTime(31000));
      expect(result.current.shown.active).toEqual([]);
      expect(result.current.shown.story).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
  it('leaves saves embedded in casts with the existing cast presentation', () => {
    const { result, attack } = setup('witness');
    const cast = create(ActSchema, {
      session: attack.session,
      id: 'cast',
      family: Family.ACT,
      verb: 'cast',
      body: {
        case: 'cast',
        value: {
          by: { kind: PartyKind.MEMBER, id: 'aldric' },
          spell: { name: 'Mockery' },
          results: [
            {
              target: { kind: PartyKind.MEMBER, id: 'guard' },
              ability: 'wis',
              save: {
                dice: [7],
                total: 9,
                against: 13,
                beaten: false,
                terms: [{ count: 1, dieSize: 20, faces: [7] }],
              },
            },
          ],
        },
      },
    });
    act(() => result.current.raw.acceptStreamActs([cast], { source: 'live' }));
    expect(result.current.shown.active).toEqual([]);
    expect(result.current.shown.diceEvents[0]?.type).toBe(
      'dice-presentation-requested'
    );
    expect(result.current.shown.story).toHaveLength(1);
  });
  it.each(['aldric', 'witness'])(
    'releases each saver independently and only the matching Story result on %s',
    (viewer) => {
      const { result, attack } = setup(viewer);
      const first = save(attack.session, 'first', 'aldric', 21),
        other = save(attack.session, 'other', 'guard', 19),
        again = save(attack.session, 'again', 'aldric', 20);
      act(() =>
        result.current.raw.acceptStreamActs([first, other, again], {
          source: 'live',
        })
      );
      const [a, b] = result.current.shown.active;
      expect(
        result.current.shown.active.map((t) => [t.roller.id, t.kind, t.total])
      ).toEqual([
        ['aldric', 'save', 21],
        ['guard', 'save', 19],
      ]);
      expect(a.label).toContain('Dexterity');
      expect(a.roller.name).toBe('Aldric');
      expect(a.rolls[0]).toMatchObject({
        terms: [
          { rolled: [4, 15], keptIndices: [1] },
          { sourceId: 'friend', sourceName: 'Bless' },
        ],
      });
      expect(a.rolls[0].against).toBeUndefined();
      expect(a.rolls[0].beaten).toBeUndefined();
      expect(result.current.shown.diceEvents).toEqual([]);
      expect(result.current.shown.story).toEqual([]);
      expect(result.current.shown.liveAnnouncement).toBeNull();
      act(() => b.finish('settled'));
      expect(result.current.shown.story.map((s) => s.id)).toEqual([
        actStoryId(other, 1),
      ]);
      expect(
        result.current.shown.storyExperiences.get(actStoryId(other, 1))
      ).toBe(b.experienceId);
      act(() => a.finish('settled'));
      const next = result.current.shown.active[0];
      expect(next.total).toBe(20);
      expect(next.experienceId).not.toBe(a.experienceId);
      act(() => a.finish('settled'));
      expect(result.current.shown.active[0]).toBe(next);
      act(() => next.finish('skipped'));
      expect(result.current.shown.story).toHaveLength(3);
      expect(result.current.shown.openExperienceIds.size).toBe(0);
      expect(
        result.current.shown.storyExperiences.get(actStoryId(first, 0))
      ).toBe(a.experienceId);
      expect(
        result.current.shown.storyExperiences.get(actStoryId(again, 2))
      ).toBe(next.experienceId);
    }
  );
  it('queues a save behind the same roller’s attack without a second map die or stalled fallback', () => {
    const { result, attack, rerender } = setup('witness');
    rerender({ paused: false, member: 'witness' });
    const missing = save(attack.session, 'partial', 'aldric', 17);
    if (missing.body.case !== 'save') throw Error();
    missing.body.value.roll!.terms = [];
    act(() =>
      result.current.raw.acceptStreamActs([attack, missing], { source: 'live' })
    );
    expect(result.current.shown.active.map((t) => t.kind)).toEqual(['attack']);
    expect(result.current.shown.diceEvents).toEqual([]);
    act(() => result.current.shown.active[0].finish('settled'));
    expect(result.current.shown.active[0].kind).toBe('damage');
    act(() => result.current.shown.active[0].finish('settled'));
    expect(result.current.shown.active[0]).toMatchObject({
      kind: 'save',
      total: 17,
      rolls: [{ terms: [] }],
    });
    act(() => result.current.shown.active[0].finish('unavailable'));
    expect(result.current.shown.active).toEqual([]);
    expect(result.current.shown.story).toHaveLength(2);
  });
  it('does not animate catch-up or let a discarded seat finish a save', () => {
    const { result, attack, rerender } = setup('witness');
    const s = save(attack.session, 's', 'aldric', 21);
    act(() => result.current.raw.acceptStreamActs([s], { source: 'live' }));
    const stale = result.current.shown.active[0];
    expect(stale.kind).toBe('save');
    rerender({ paused: false, member: 'other' });
    act(() => stale.finish('settled'));
    act(() => result.current.raw.acceptStreamActs([s], { source: 'catchup' }));
    expect(result.current.shown.active).toEqual([]);
    expect(result.current.shown.story).toHaveLength(1);
    expect(result.current.shown.storyExperiences.size).toBe(0);
  });
});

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
