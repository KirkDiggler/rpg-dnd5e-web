// @vitest-environment node
/**
 * The reveal order bug: a monster hit the floor while the d20 that felled it
 * was still tumbling, because `struck`/`downed` both refresh 'view' the
 * instant they arrive while only the Story projection was paced.
 *
 * These tests pin both halves — the pure hold, and the selector that decides
 * who is held — including the case that matters most: the hold must END.
 */
import type {
  DicePresentationReleasedEvent,
  DicePresentationRequestedEvent,
} from '@/components/ui/dice/dicePresentationEvent';
import { createDicePresentationRelease } from '@/components/ui/dice/dicePresentationRelease';
import { createNeutralVisualThrowProfile } from '@/components/ui/dice/visualThrowProfile';
import {
  MemberKind,
  Standing,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { describe, expect, it } from 'vitest';
import {
  emptyPresentation,
  reduceCombatPresentation,
  selectCurrentDiceEvents,
  selectUnresolvedAttackTargets,
  selectVisibleResult,
  type CombatPresentationFact,
  type CombatPresentationState,
} from './combat-experience/presentation';
import { createAttackAuthorityFixture } from './combat-experience/presentation.test-fixtures';
import { holdDownedReveal } from './downedReveal';
import type { SightedMember } from './sightingEntities';

const config = {
  session: 'crypt-run',
  viewerMember: 'aldric',
  memberNames: { aldric: 'Aldric', 'skeleton-guard': 'Skeleton Guard' },
  rollerRoles: {
    aldric: 'player' as const,
    'skeleton-guard': 'monster' as const,
  },
};

/** Mirrors presentation.test.ts's own helper — a real release, built the way
 * the dice layer builds one, not a hand-shaped stub the reducer would
 * silently reject as ineligible. */
function releaseFact(state: CombatPresentationState): CombatPresentationFact {
  const request = selectCurrentDiceEvents(state).find(
    (event): event is DicePresentationRequestedEvent =>
      event.type === 'dice-presentation-requested'
  );
  if (!request) throw new Error('expected a current dice request');
  const event: DicePresentationReleasedEvent = {
    schemaVersion: 1,
    type: 'dice-presentation-released',
    eventId: `${request.presentationId}:release`,
    presentationId: request.presentationId,
    release: createDicePresentationRelease({
      presentationId: request.presentationId,
      presetId: request.die.presetId,
      throwProfile: createNeutralVisualThrowProfile(101),
    }),
  };
  return { type: 'local-release', event };
}

function member(
  subject: string,
  standing: Standing = Standing.UP
): SightedMember {
  return {
    subject,
    name: subject,
    kind: MemberKind.MONSTER,
    monsterRefId: 'skeleton',
    stance: '',
    position: { x: 0, y: 0, z: 0 },
    remembered: false,
    standing,
    equipment: undefined,
  };
}

describe('holdDownedReveal', () => {
  const prior = [member('skeleton-guard')];
  it('does not invent a previous standing for an already down or newly seen body', () => {
    const entities = [member('skeleton-guard', Standing.DOWNED)];
    const pending = new Set(['skeleton-guard']);
    expect(holdDownedReveal(entities, pending, entities)).toBe(entities);
    expect(holdDownedReveal(entities, pending, [])).toBe(entities);
  });
  it('holds a previously upright subject whose roll has not been revealed', () => {
    const entities = [member('skeleton-guard', Standing.DOWNED)];
    const held = holdDownedReveal(entities, new Set(['skeleton-guard']), prior);
    expect(held[0]?.standing).toBe(Standing.UP);
  });

  it('leaves a downed subject alone once nothing is unresolved', () => {
    const entities = [member('skeleton-guard', Standing.DOWNED)];
    expect(holdDownedReveal(entities, new Set(), prior)).toBe(entities);
  });

  it('holds only the unresolved subject, not every downed monster on the map', () => {
    const entities = [
      member('skeleton-guard', Standing.DOWNED),
      member('skeleton-archer', Standing.DOWNED),
    ];
    const held = holdDownedReveal(entities, new Set(['skeleton-guard']), [
      ...prior,
      member('skeleton-archer'),
    ]);
    expect(held[0]?.standing).toBe(Standing.UP);
    expect(held[1]?.standing).toBe(Standing.DOWNED);
  });

  it('never marks anyone downed — the hold only runs one direction', () => {
    // An UP subject that happens to be the target of an unresolved attack
    // must not be pre-emptively felled by the client.
    const entities = [member('skeleton-guard', Standing.UP)];
    const held = holdDownedReveal(entities, new Set(['skeleton-guard']), prior);
    expect(held[0]?.standing).toBe(Standing.UP);
    expect(held).toBe(entities);
  });

  it('returns the same array when no entity actually changed', () => {
    // Referential stability matters: this feeds a memo that drives the canvas.
    const entities = [member('skeleton-guard', Standing.UP)];
    expect(holdDownedReveal(entities, new Set(['someone-else']), prior)).toBe(
      entities
    );
  });
});

describe('selectUnresolvedAttackTargets', () => {
  it('releases a downed monster when a settled post-roll attack receives its later outcome', () => {
    const paused = createAttackAuthorityFixture({
      seq: 23n,
      presentationId: 'inspired-attack',
      roll: 9,
      total: 13,
      against: 0,
      hit: false,
      damage: 0,
    });
    const outcome = createAttackAuthorityFixture({
      seq: 24n,
      presentationId: 'inspired-attack',
      roll: 9,
      total: 16,
      against: 15,
      hit: true,
      damage: 8,
    });
    let state = reduceCombatPresentation(
      emptyPresentation(config),
      paused.responseFact
    );
    state = reduceCombatPresentation(state, releaseFact(state));
    expect(selectUnresolvedAttackTargets(state).has('skeleton-guard')).toBe(
      true
    );
    state = reduceCombatPresentation(state, outcome.streamFact());
    expect(selectVisibleResult(state)).toMatchObject({ hit: true, total: 16 });
    const shown = holdDownedReveal(
      [member('skeleton-guard', Standing.DOWNED)],
      selectUnresolvedAttackTargets(state),
      [member('skeleton-guard')]
    );
    expect(shown[0]?.standing).toBe(Standing.DOWNED);
    expect(selectUnresolvedAttackTargets(state).size).toBe(0);

    // Retirement is per presentation, not a permanent exemption for a target.
    const next = createAttackAuthorityFixture({
      seq: 25n,
      presentationId: 'another-attack',
    });
    state = reduceCombatPresentation(state, next.responseFact);
    expect(selectUnresolvedAttackTargets(state).has('skeleton-guard')).toBe(
      true
    );
  });

  it("holds the player's own live target until the dice release, then lets go", () => {
    const facts = createAttackAuthorityFixture();

    const armed = reduceCombatPresentation(
      emptyPresentation(config),
      facts.responseFact
    );
    const reconciled = reduceCombatPresentation(armed, facts.streamFact());

    // The roll has NOT been shown yet — the Story result is still hidden,
    // and the target is held. These two must agree; that is the whole point
    // of reusing isVisible rather than inventing a second rule.
    expect(selectVisibleResult(reconciled)).toBeUndefined();
    expect([...selectUnresolvedAttackTargets(reconciled)]).toEqual([
      'skeleton-guard',
    ]);

    const released = reduceCombatPresentation(
      reconciled,
      releaseFact(reconciled)
    );

    expect(selectVisibleResult(released)?.d20).toBe(12);
    expect(selectUnresolvedAttackTargets(released).size).toBe(0);
  });

  it('never holds a catch-up record, which settles auto and is visible at once', () => {
    const facts = createAttackAuthorityFixture();
    const historical = reduceCombatPresentation(
      emptyPresentation(config),
      facts.streamFact('catchup')
    );
    expect(selectUnresolvedAttackTargets(historical).size).toBe(0);
  });

  it("never holds a monster's attack on the player", () => {
    const facts = createAttackAuthorityFixture({
      attacker: 'skeleton-guard',
      target: 'aldric',
    });
    const state = reduceCombatPresentation(
      emptyPresentation(config),
      facts.streamFact()
    );
    expect(selectUnresolvedAttackTargets(state).size).toBe(0);
  });
});
