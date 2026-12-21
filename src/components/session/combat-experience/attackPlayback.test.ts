import { create } from '@bufbuild/protobuf';
import {
  AttackActSchema,
  AttackOutcome,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { describe, expect, it, vi } from 'vitest';
import { AttackPlayback } from './attackPlayback';

function swing(outcome = AttackOutcome.HIT) {
  return create(AttackActSchema, {
    by: { id: 'alice' },
    to: { id: 'guard' },
    attack: { name: 'Greatsword' },
    outcome,
    roll: {
      dice: [15],
      total: 20,
      against: 13,
      beaten: true,
      terms: [{ count: 1, dieSize: 20, faces: [15] }],
    },
    damage: 14,
    damageComponents: [
      {
        roll: {
          dice: [6, 5],
          total: 11,
          terms: [
            {
              count: 2,
              dieSize: 6,
              faces: [6, 5],
              rolled: [1, 5],
              rerolls: [{ before: 1, after: 6 }],
            },
          ],
        },
      },
      { roll: { total: 3, expression: '3' } },
    ],
  });
}

describe('ordinary attack playback', () => {
  it('keeps the roller and witness independent through the last recorded reroll', () => {
    const delivered = swing();
    const notify = vi.fn();
    const roller = new AttackPlayback('alice/1', delivered, 'Alice', notify);
    const witness = new AttackPlayback('bob/1', delivered, 'Alice', vi.fn());
    expect(roller.active).toBeUndefined();
    roller.start();
    witness.start();
    const first = roller.active!;
    expect(first).toMatchObject({
      kind: 'attack',
      total: 20,
      roller: { id: 'alice', name: 'Alice' },
    });
    expect(first).not.toHaveProperty('outcome');
    expect(first.rolls[0]?.beaten).toBeUndefined();
    expect(first.rolls[0]?.against).toBeUndefined();
    expect(first.rolls[0]?.terms).toEqual(delivered.roll?.terms);
    expect(delivered.roll?.against).toBe(13);
    expect(roller.verdict).toBeUndefined();
    first.finish('settled');
    expect(roller.verdict).toBe('Hit');
    expect(witness.verdict).toBeUndefined();
    expect(witness.active?.kind).toBe('attack');
    const damage = roller.active!;
    expect(damage).toMatchObject({ kind: 'damage', total: 14 });
    expect(damage.rolls).toEqual(delivered.damageComponents.map((c) => c.roll));
    expect(damage.id).not.toBe(first.id);
    first.finish('settled');
    roller.start();
    expect(roller.active).toBe(damage);
    expect(roller.resolved).toBe(false);
    damage.finish('settled');
    expect(roller.resolved).toBe(true);
    expect(roller.active).toBeUndefined();
    expect(witness.resolved).toBe(false);
    expect(notify).toHaveBeenCalledTimes(2);
  });
  it('uses the delivered miss, not the total, and never throws damage for it', () => {
    const play = new AttackPlayback(
      '1',
      swing(AttackOutcome.MISS),
      'Alice',
      vi.fn()
    );
    play.start();
    play.active!.finish('unavailable');
    expect(play.verdict).toBe('Miss');
    expect(play.resolved).toBe(true);
    expect(play.trace).toContainEqual({ id: '1/attack', exit: 'unavailable' });
  });
  it('does not invent a miss or dice for an absent outcome or flat damage', () => {
    const unknown = swing(AttackOutcome.UNSPECIFIED);
    const play = new AttackPlayback('2', unknown, 'Alice', vi.fn());
    play.start();
    play.active!.finish('settled');
    expect(play.verdict).toBeUndefined();
    expect(play.resolved).toBe(true);
    const flat = swing();
    flat.damageComponents.shift();
    const hit = new AttackPlayback('3', flat, 'Alice', vi.fn());
    hit.start();
    hit.active!.finish('skipped');
    expect(hit.resolved).toBe(true);
  });
  it('disconnects a late report on seat change', () => {
    const notify = vi.fn();
    const play = new AttackPlayback('1', swing(), 'Alice', notify);
    play.start();
    const stale = play.active!;
    play.cancel();
    stale.finish('settled');
    expect(notify).not.toHaveBeenCalled();
    expect(play.active).toBeUndefined();
    expect(play.verdict).toBeUndefined();
  });
});
