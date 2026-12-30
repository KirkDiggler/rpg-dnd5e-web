// @vitest-environment node
import { createNeutralVisualThrowProfile } from '@/components/ui/dice/visualThrowProfile';
import { create } from '@bufbuild/protobuf';
import { DeathSaveResponseSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import {
  DeathSaveContinuation,
  DeathSaveOutcome,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  ActSchema,
  ClockMark,
  Family,
  PartyKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { describe, expect, it } from 'vitest';
import { localWorldDieReleaseEvent } from '../local-world-die/localWorldDieAuthority';
import {
  deathSaveResponseFact,
  emptyPresentation,
  reduceCombatPresentation,
  selectBlocksManualEndTurn,
  selectConcealsDeathSaveTruth,
  selectCurrentPresentation,
  selectSettledDeathSave,
  selectVisibleStory,
} from './presentation';
import { createAttackAuthorityFixture } from './presentation.test-fixtures';

const response = create(DeathSaveResponseSchema, {
  seq: 27n,
  roll: 12,
  outcome: DeathSaveOutcome.SUCCESS,
  successesAdded: 1,
  successes: 2,
  failures: 1,
  successesNeeded: 7,
  failuresRemaining: 9,
  continuation: DeathSaveContinuation.END_TURN,
  presentationId: 'presentation_opaque-token',
});
/** The death save as every recipient's act stream carries it. */
function deathSaveAct(
  presentationId: string = response.presentationId,
  roll: number = response.roll
) {
  return create(ActSchema, {
    session: 'crypt-run',
    id: 'id-death-save',
    act: 'death_save:id-death-save',
    verb: 'death_save',
    family: Family.ACT,
    body: {
      case: 'deathSave',
      value: {
        by: { kind: PartyKind.MEMBER, id: 'fighter-1' },
        roll: { dice: [roll], total: roll },
        outcome: DeathSaveOutcome[response.outcome].toLowerCase(),
        successesAdded: response.successesAdded,
        failuresAdded: response.failuresAdded,
        successes: response.successes,
        failures: response.failures,
        successesNeeded: response.successesNeeded,
        failuresRemaining: response.failuresRemaining,
        stabilized: response.stabilized,
        dead: response.dead,
        recovered: response.recovered,
        hpRestored: response.hpRestored,
        continuation:
          DeathSaveContinuation[response.continuation].toLowerCase(),
        presentationId,
      },
    },
  });
}
const event = deathSaveAct();

const metadata = { source: 'live' as const, deliveredAt: 1 } as never;

function configured(viewerMember = 'fighter-1') {
  return emptyPresentation({
    session: 'crypt-run',
    viewerMember,
    memberNames: { 'fighter-1': 'Aldric', 'wizard-1': 'Lyra' },
    rollerRoles: { 'fighter-1': 'player', 'wizard-1': 'player' },
  });
}

describe('shared Death Save d20 presentation', () => {
  it('accepts provider dot/tilde presentation tokens for the physical request path', () => {
    const dotted = create(DeathSaveResponseSchema, {
      ...response,
      presentationId: 'presentation.death-save~v1',
    });
    const state = reduceCombatPresentation(
      configured(),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response: dotted,
      })
    );

    expect(selectCurrentPresentation(state)?.request).toMatchObject({
      presentationId: 'presentation.death-save~v1',
      authoritySeq: 27n,
    });
    expect(selectCurrentPresentation(state)?.semanticFallback).toBe(false);
  });

  it.each([
    'presentation/death-save',
    'presentation\u0000death-save',
    'p'.repeat(129),
  ])(
    'routes unsafe provider token %j to semantic fallback without early reveal',
    (presentationId) => {
      const unsafeResponse = create(DeathSaveResponseSchema, {
        ...response,
        presentationId,
      });
      const unsafeEvent = deathSaveAct(presentationId);
      let state = reduceCombatPresentation(
        reduceCombatPresentation(
          configured(),
          deathSaveResponseFact({
            session: 'crypt-run',
            member: 'fighter-1',
            response: unsafeResponse,
          })
        ),
        { type: 'stream-act', act: unsafeEvent, index: 0, seq: 103n, metadata }
      );
      const pending = selectCurrentPresentation(state)!;

      expect(pending.request).toBeUndefined();
      expect(pending.semanticFallback).toBe(true);
      expect(selectVisibleStory(state)).toEqual([]);

      state = reduceCombatPresentation(state, {
        type: 'semantic-release',
        presentationKey: pending.key,
      });
      expect(selectVisibleStory(state)[0]?.headline).toBe(
        'Aldric rolls a death save'
      );
    }
  );

  it('settles the intended Death Save witness when an Attack shares its visible token', () => {
    // Handed to the fixture rather than matched against its default, so this
    // stays a real collision even if the fixture's default token ever changes.
    const collidingToken = 'presentation~crypt-run~23';
    const attack = createAttackAuthorityFixture({
      session: 'crypt-run',
      seq: 23n,
      attacker: 'fighter-1',
      presentationId: collidingToken,
    });
    const collidingDeathSave = deathSaveAct(collidingToken);
    let state = reduceCombatPresentation(
      reduceCombatPresentation(configured('wizard-1'), {
        type: 'stream-act',
        act: attack.act,
        index: 0,
        seq: 103n,
        metadata,
      }),
      {
        type: 'stream-act',
        act: collidingDeathSave,
        index: 0,
        seq: 103n,
        metadata,
      }
    );
    const attackBefore = state.presentations.find(
      (record) => record.authority.kind === 'attack'
    );
    // Guard the premise. Every other assertion here is satisfied trivially by
    // an attack that never shared the token, so without this the test passes
    // whether or not the collision it is named for actually happened.
    expect(attackBefore?.authority.presentationId).toBe(collidingToken);

    state = reduceCombatPresentation(state, {
      type: 'witness-settlement',
      presentationId: collidingToken,
    });

    expect(
      state.presentations.find(
        (record) => record.authority.kind === 'death-save'
      )?.settlement
    ).toBe('released');
    expect(
      state.presentations.find((record) => record.authority.kind === 'attack')
    ).toBe(attackBefore);
    expect(selectVisibleStory(state).at(-1)?.headline).toBe(
      'Aldric rolls a death save'
    );
  });

  it('keeps opaque presentation identity separate from actor recipient-local authority sequence', () => {
    const state = reduceCombatPresentation(
      configured(),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );
    const current = selectCurrentPresentation(state)!;

    expect(current.authority).toMatchObject({
      kind: 'death-save',
      roller: 'fighter-1',
      presentationId: 'presentation_opaque-token',
      authoritySeq: 27n,
    });
    expect(current.request).toMatchObject({
      presentationId: 'presentation_opaque-token',
      authoritySeq: 27n,
      roller: { entityId: 'fighter-1', role: 'player' },
      die: { authoritativeResult: 12 },
    });
  });

  it('matches a witness event by opaque token even when its local event sequence differs', () => {
    const responseFirst = reduceCombatPresentation(
      reduceCombatPresentation(
        configured(),
        deathSaveResponseFact({
          session: 'crypt-run',
          member: 'fighter-1',
          response,
        })
      ),
      { type: 'stream-act', act: event, index: 0, seq: 103n, metadata }
    );
    const eventFirst = reduceCombatPresentation(
      reduceCombatPresentation(configured(), {
        type: 'stream-act',
        act: event,
        index: 0,
        seq: 103n,
        metadata,
      }),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );

    expect(responseFirst.presentations).toHaveLength(1);
    expect(eventFirst.presentations).toHaveLength(1);
    expect(responseFirst.presentations[0]?.conflicted).toBe(false);
    expect(eventFirst.presentations[0]?.conflicted).toBe(false);
  });

  it('keeps witness narration and refreshed current-state truth hidden until that shared throw settles in bounds', () => {
    let state = reduceCombatPresentation(configured('wizard-1'), {
      type: 'stream-act',
      act: event,
      index: 0,
      seq: 103n,
      metadata,
    });
    const witnessRecord = selectCurrentPresentation(state)!;
    expect(witnessRecord).toMatchObject({
      presentationId: 'presentation_opaque-token',
      settlement: 'armed',
      authority: { seq: 103n },
    });
    expect(Object.hasOwn(witnessRecord.authority, 'authoritySeq')).toBe(false);
    expect(Object.hasOwn(witnessRecord.request!, 'authoritySeq')).toBe(false);
    expect(selectVisibleStory(state)).toEqual([]);
    expect(selectConcealsDeathSaveTruth(state)).toBe(true);

    state = reduceCombatPresentation(state, {
      type: 'witness-settlement',
      presentationId: 'presentation_opaque-token',
    });
    expect(selectConcealsDeathSaveTruth(state)).toBe(false);
    expect(selectVisibleStory(state)[0]?.headline).toBe(
      'Aldric rolls a death save'
    );
  });

  it('upgrades event-first local authority from the actor response without parsing or borrowing the event sequence', () => {
    let state = reduceCombatPresentation(configured(), {
      type: 'stream-act',
      act: event,
      index: 0,
      seq: 103n,
      metadata,
    });
    let current = selectCurrentPresentation(state)!;
    expect(Object.hasOwn(current.authority, 'authoritySeq')).toBe(false);
    expect(Object.hasOwn(current.request!, 'authoritySeq')).toBe(false);
    expect(selectBlocksManualEndTurn(state)).toBe(true);

    state = reduceCombatPresentation(
      state,
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );
    current = selectCurrentPresentation(state)!;
    expect(current.authority.authoritySeq).toBe(27n);
    expect(current.request?.authoritySeq).toBe(27n);
    expect(current.authority.seq).toBe(103n);
  });

  it('releases the other tab’s event-only save when its turn ends, without running continuation', () => {
    const save = reduceCombatPresentation(configured(), {
      type: 'stream-act',
      act: event,
      index: 0,
      seq: 182n,
      metadata,
    });
    const end = (member: string, seq: bigint) => ({
      type: 'stream-act' as const,
      index: 0,
      seq,
      metadata,
      act: create(ActSchema, {
        session: 'crypt-run',
        id: `end-${member}-${seq}`,
        family: Family.CLOCK,
        body: {
          case: 'clock',
          value: {
            mark: ClockMark.TURN_ENDED,
            turn: { member: { kind: PartyKind.MEMBER, id: member } },
          },
        },
      }),
    });
    const ended = end('fighter-1', 183n);
    const earlier = end('fighter-1', 181n);
    const laterSave = reduceCombatPresentation(
      reduceCombatPresentation(configured(), earlier),
      {
        type: 'stream-act',
        act: event,
        index: 0,
        seq: 182n,
        metadata,
      }
    );
    expect(
      selectConcealsDeathSaveTruth(
        reduceCombatPresentation(laterSave, { ...earlier, seq: 184n })
      )
    ).toBe(true);
    const answer = deathSaveResponseFact({
      session: 'crypt-run',
      member: 'fighter-1',
      response,
    });
    expect(
      selectConcealsDeathSaveTruth(
        reduceCombatPresentation(save, end('wizard-1', 183n))
      )
    ).toBe(true);
    expect(
      selectConcealsDeathSaveTruth(
        reduceCombatPresentation(save, end('fighter-1', 181n))
      )
    ).toBe(true);
    const owner = reduceCombatPresentation(save, answer);
    expect(
      selectBlocksManualEndTurn(reduceCombatPresentation(owner, ended))
    ).toBe(true);
    const resumed = reduceCombatPresentation(save, ended);
    expect(selectConcealsDeathSaveTruth(resumed)).toBe(false);
    expect(selectBlocksManualEndTurn(resumed)).toBe(false);
    expect(resumed.pendingLocalKeys).toEqual([]);
    expect(selectSettledDeathSave(resumed)).toBeUndefined();
    expect(
      selectSettledDeathSave(reduceCombatPresentation(resumed, answer))
    ).toBeUndefined();
  });

  it('auto-settles a response-first local Death Save when reconnect delivers its matching event as catch-up', () => {
    let state = reduceCombatPresentation(
      configured(),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );
    const pendingKey = selectCurrentPresentation(state)!.key;
    expect(state.pendingLocalKeys).toEqual([pendingKey]);
    expect(selectConcealsDeathSaveTruth(state)).toBe(true);

    state = reduceCombatPresentation(state, {
      type: 'stream-act',
      act: event,
      index: 0,
      seq: 103n,
      metadata: { source: 'catchup', deliveredAt: 2 } as never,
    });

    expect(selectCurrentPresentation(state)).toMatchObject({
      key: pendingKey,
      eventAccepted: true,
      eventSource: 'catchup',
      settlement: 'auto',
      locallyArmedResponse: false,
    });
    expect(state.pendingLocalKeys).toEqual([]);
    expect(selectConcealsDeathSaveTruth(state)).toBe(false);
    expect(selectVisibleStory(state)[0]?.headline).toBe(
      'Aldric rolls a death save'
    );
    expect(selectSettledDeathSave(state)).toBeUndefined();
  });

  it('fails closed when response-first catch-up carries mismatched Death Save authority', () => {
    let state = reduceCombatPresentation(
      configured(),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );
    const mismatch = deathSaveAct(response.presentationId, 13);

    state = reduceCombatPresentation(state, {
      type: 'stream-act',
      act: mismatch,
      index: 0,
      seq: 103n,
      metadata: { source: 'catchup', deliveredAt: 2 } as never,
    });

    expect(selectCurrentPresentation(state)).toMatchObject({
      conflicted: true,
      settlement: 'auto',
    });
    expect(state.pendingLocalKeys).toEqual([]);
    expect(selectVisibleStory(state)).toEqual([]);
    expect(selectSettledDeathSave(state)).toBeUndefined();
    expect(state.diagnostics.at(-1)).toContain('conflicting authority');
  });

  it('converges event-before-release and release-before-event on one visible result', () => {
    const responseState = reduceCombatPresentation(
      configured(),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );
    const release = localWorldDieReleaseEvent(
      selectCurrentPresentation(responseState)!.request!,
      createNeutralVisualThrowProfile(27)
    );
    const eventBeforeRelease = reduceCombatPresentation(
      reduceCombatPresentation(responseState, {
        type: 'stream-act',
        act: event,
        index: 0,
        seq: 103n,
        metadata,
      }),
      { type: 'local-release', event: release }
    );
    const releaseBeforeEvent = reduceCombatPresentation(
      reduceCombatPresentation(responseState, {
        type: 'local-release',
        event: release,
      }),
      { type: 'stream-act', act: event, index: 0, seq: 103n, metadata }
    );

    expect(selectVisibleStory(eventBeforeRelease)).toEqual(
      selectVisibleStory(releaseBeforeEvent)
    );
    expect(selectCurrentPresentation(eventBeforeRelease)?.settlement).toBe(
      'released'
    );
    expect(selectCurrentPresentation(releaseBeforeEvent)?.settlement).toBe(
      'released'
    );
  });

  it('diagnoses a conflicting Death Save release without replacing the accepted release', () => {
    let state = reduceCombatPresentation(
      configured(),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );
    const request = selectCurrentPresentation(state)!.request!;
    state = reduceCombatPresentation(state, {
      type: 'local-release',
      event: localWorldDieReleaseEvent(
        request,
        createNeutralVisualThrowProfile(27)
      ),
    });
    const accepted = selectCurrentPresentation(state)!.release;

    const conflict = reduceCombatPresentation(state, {
      type: 'local-release',
      event: localWorldDieReleaseEvent(
        request,
        createNeutralVisualThrowProfile(99)
      ),
    });

    expect(selectCurrentPresentation(conflict)?.release).toBe(accepted);
    expect(conflict.diagnostics.at(-1)).toContain('conflicting release');
  });

  it('reveals nothing until an in-bounds release and retains the same result/token for presentation retry', () => {
    let state = reduceCombatPresentation(
      configured(),
      deathSaveResponseFact({
        session: 'crypt-run',
        member: 'fighter-1',
        response,
      })
    );
    state = reduceCombatPresentation(state, {
      type: 'stream-act',
      act: event,
      index: 0,
      seq: 103n,
      metadata,
    });
    const request = selectCurrentPresentation(state)!.request!;

    expect(selectVisibleStory(state)).toEqual([]);
    expect(selectConcealsDeathSaveTruth(state)).toBe(true);
    expect(selectCurrentPresentation(state)?.settlement).toBe('armed');
    expect(selectCurrentPresentation(state)?.request).toBe(request);

    state = reduceCombatPresentation(state, {
      type: 'local-release',
      event: localWorldDieReleaseEvent(
        request,
        createNeutralVisualThrowProfile(27)
      ),
    });
    expect(selectConcealsDeathSaveTruth(state)).toBe(false);
    // The revealed line carries the provider's outcome and its tally.
    expect(selectVisibleStory(state)[0]).toMatchObject({
      headline: 'Aldric rolls a death save',
      detail: 'success: 2 successes, 1 failure, 12',
    });

    const duplicate = reduceCombatPresentation(state, {
      type: 'local-release',
      event: state.presentations[0]!.release!,
    });
    expect(duplicate).toBe(state);
  });

  it('keeps catch-up Death Saves current and never applies concealment to Attack', () => {
    const historical = reduceCombatPresentation(configured('wizard-1'), {
      type: 'stream-act',
      act: event,
      index: 0,
      seq: 103n,
      metadata: { source: 'catchup', deliveredAt: 1 } as never,
    });
    const attack = createAttackAuthorityFixture({
      session: 'crypt-run',
      attacker: 'fighter-1',
    });
    const liveAttack = reduceCombatPresentation(configured(), {
      type: 'stream-act',
      act: attack.act,
      index: 0,
      seq: 103n,
      metadata,
    });

    expect(selectConcealsDeathSaveTruth(historical)).toBe(false);
    expect(selectConcealsDeathSaveTruth(liveAttack)).toBe(false);
  });
});
