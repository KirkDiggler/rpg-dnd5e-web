import { clone, create, fromJson } from '@bufbuild/protobuf';
import {
  ActSchema,
  AttackOutcome,
  ClockMark,
  DamageComponentSchema,
  Family,
  RollSchema,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createAttackAuthorityFixture } from './presentation.test-fixtures';
import { useAttackPlayback } from './useAttackPlayback';
import { useCombatPresentation } from './useCombatPresentation';
// Captured RollWindowOpened and AttackAct.roll extracts, toolkit#3118 comment 8046706117.
import wire from './attackWindow.recorded.json';

function setup(seat: string, choice: 'spend' | 'keep') {
  const { presentationId } = wire.opening;
  const fixture = createAttackAuthorityFixture({
    attacker: 'alice',
    presentationId,
    roll: 15,
    total: 20,
    against: 0,
    hit: false,
  });
  fixture.response.paused = true;
  const outcome = fixture.act;
  if (outcome.body.case !== 'attack') throw Error();
  const attack = outcome.body.value;
  attack.roll = fromJson(RollSchema, wire[choice]);
  attack.outcome = AttackOutcome.HIT;
  attack.damage = 11;
  attack.damageComponents = [
    create(DamageComponentSchema, {
      roll: {
        dice: [8],
        terms: [{ count: 1, dieSize: 8, faces: [8] }],
        total: 8,
      },
    }),
  ];
  const opening = fromJson(ActSchema, {
    session: outcome.session,
    id: 'opening',
    act: outcome.act,
    family: Family.CLOCK,
    clock: { mark: ClockMark.ROLL_WINDOW_OPENED, rollWindow: wire.opening },
  });
  const hook = renderHook(
    (name: string) => {
      const view = useCombatPresentation({
        session: outcome.session,
        viewerMember: seat,
        memberNames: { alice: 'Alice', bella: name },
        memberRoles: { alice: 'player', bella: 'player' },
      });
      return { view, shown: useAttackPlayback(view, new Set()) };
    },
    { initialProps: 'Bella' }
  );
  const stream = (event: Act, source: 'live' | 'catchup' = 'live') =>
    act(() => hook.result.current.view.acceptStreamActs([event], { source }));
  const respond = () =>
    act(() =>
      hook.result.current.view.acceptAttackResponse(fixture.responseFact)
    );
  const shown = () => hook.result.current.shown;
  return { attack, opening, outcome, stream, respond, shown, hook };
}
it('leaves incomplete legacy windows with the existing map choice', () => {
  const { opening, respond, stream, shown } = setup('alice', 'spend');
  if (opening.body.case !== 'clock') throw Error();
  opening.body.value.rollWindow!.roll!.terms = [];
  respond();
  stream(opening);
  expect(shown().active).toEqual([]);
  expect(shown().diceEvents).toHaveLength(1);
});
it('keeps a decision open without a throw timeout and counts terms, not rolled dice', () => {
  vi.useFakeTimers();
  try {
    const { opening, attack, outcome, stream, shown } = setup('bella', 'spend');
    if (opening.body.case !== 'clock') throw Error();
    for (const roll of [opening.body.value.rollWindow!.roll!, attack.roll!]) {
      Object.assign(roll.terms[0]!, {
        count: 2,
        rolled: [15, 15],
        keptIndices: [0],
      });
    }
    stream(opening);
    const [first] = shown().active;
    expect(first!.rolls[0]!.terms[0]!.rolled).toEqual([15, 15]);
    act(() => first!.finish('settled'));
    act(() => vi.advanceTimersByTime(60000));
    expect(shown().openExperienceIds.has(first!.experienceId)).toBe(true);
    expect(shown().active).toEqual([]);
    stream(outcome);
    expect(shown().active[0]?.rolls[0]?.terms).toMatchObject([{ dieSize: 6 }]);
  } finally {
    vi.useRealTimers();
  }
});
it('does not replay historical windows', () => {
  const { opening, outcome, stream, shown } = setup('bella', 'spend');
  stream(opening, 'catchup');
  stream(outcome, 'catchup');
  expect(shown().active).toEqual([]);
  expect(shown().openExperienceIds.size).toBe(0);
  expect(shown().result?.total).toBe(26);
});
it.each(['conflict', 'catchup'] as const)(
  'releases the owner opening without playing a %s final',
  (mode) => {
    const { opening, outcome, stream, respond, shown, hook } = setup(
      'alice',
      'spend'
    );
    respond();
    stream(opening);
    const [first] = shown().active;
    expect(first?.kind).toBe('attack');
    if (mode === 'conflict') {
      stream(outcome);
      const other = clone(ActSchema, outcome);
      if (other.body.case !== 'attack') throw Error();
      other.body.value.damage++;
      stream(other);
      expect(
        hook.result.current.view.state.presentations.every((r) => r.conflicted)
      ).toBe(true);
      expect(shown().active).toEqual([]);
      expect(hook.result.current.view.state.pendingLocalKeys).toEqual([]);
      hook.rerender('Bella the Bard');
    } else {
      stream(outcome, 'catchup');
      expect(shown().active).toEqual([first]);
    }
    expect(shown().diceEvents).toEqual([]);
    act(() => first!.finish('settled'));
    expect(hook.result.current.view.state.pendingLocalKeys).toEqual([]);
    expect(shown().active).toEqual([]);
    expect(shown().openExperienceIds.size).toBe(0);
    expect(shown().verdicts).toEqual([]);
  }
);
it('does not infer an added die when the original terms changed', () => {
  const { opening, attack, outcome, stream, shown } = setup('bella', 'spend');
  attack.roll!.terms[0]!.sourceId = 'other';
  stream(opening);
  stream(outcome);
  act(() => shown().active[0]!.finish('settled'));
  expect(shown().active[0]?.kind).toBe('damage');
});
for (const choice of ['spend', 'keep'] as const) {
  it.each([
    'response-first',
    'window-first',
    'witness',
    'slow-witness',
    'slow-owner',
  ])('%s: one d20 then ' + choice, (mode) => {
    const owner = !mode.includes('witness');
    const { opening, outcome, stream, respond, shown, hook } = setup(
      owner ? 'alice' : 'bella',
      choice
    );
    if (mode === 'response-first' || mode === 'slow-owner') {
      respond();
      expect(shown().diceEvents).toEqual([]);
    }
    stream(opening);
    if (mode === 'window-first') respond();
    const [first] = shown().active;
    expect(first?.kind).toBe('attack');
    expect(first?.total).toBe(20);
    expect(shown().diceEvents).toEqual([]);
    expect(shown().story).toEqual([]);
    if (mode.startsWith('slow')) {
      stream(outcome);
      hook.rerender('Bella the Bard');
      if (owner)
        expect(hook.result.current.view.state.pendingLocalKeys).toHaveLength(1);
    }
    expect(shown().result).toBeUndefined();
    expect(shown().active).toEqual([first]);
    act(() => first!.finish('settled'));
    if (!mode.startsWith('slow')) {
      expect(shown().openExperienceIds.has(first!.experienceId)).toBe(true);
      expect(shown().active).toEqual([]);
      expect(shown().verdicts).toEqual([]);
      expect(shown().story).toHaveLength(1);
      if (owner)
        expect(hook.result.current.view.state.pendingLocalKeys).toEqual([]);
      stream(outcome);
    }
    if (choice === 'spend') {
      const [extra] = shown().active;
      expect(extra).toMatchObject({
        experienceId: first!.experienceId,
        rollId: first!.rollId,
        kind: 'contribution',
        total: 26,
        roller: { id: 'alice' },
      });
      expect(extra!.id).not.toBe(first!.id);
      expect(extra!.rolls[0]!.terms).toMatchObject([
        { sourceId: 'bella', faces: [6] },
      ]);
      expect(extra!.rolls[0]!.against).toBeUndefined();
      expect(extra!.rolls[0]!.beaten).toBeUndefined();
      expect(shown().result).toBeUndefined();
      expect(shown().story).toHaveLength(1);
      expect(shown().verdicts).toEqual([]);
      act(() => extra!.finish('settled'));
    }
    const [damage] = shown().active;
    expect(damage).toMatchObject({
      experienceId: first!.experienceId,
      kind: 'damage',
      total: 11,
    });
    expect(damage!.rollId).not.toBe(first!.rollId);
    expect(shown().verdicts).toEqual(['Alice · Hit']);
    expect(shown().result).toBeUndefined();
    act(() => damage!.finish('settled'));
    expect(shown().active).toEqual([]);
    expect(shown().openExperienceIds.size).toBe(0);
    expect(hook.result.current.view.state.pendingLocalKeys).toEqual([]);
    expect(shown().result?.total).toBe(wire[choice].total);
    expect(shown().diceEvents).toEqual([]);
  });
}
