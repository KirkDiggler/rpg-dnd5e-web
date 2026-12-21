import { expect, it } from 'vitest';
import { availableRoleLook, dealLook, validateCastRoles } from './castRoles';
const a = 'dnd5e:npcs:goblin:warrior-male-01',
  b = 'dnd5e:npcs:kingdom:merchant-01';
const missing = 'dnd5e:npcs:village:retired';
it('keeps an explicit idle on its exact published look and refuses invalid assignments', () => {
  const role = {
    id: 'guests',
    name: 'Guests',
    lookRefs: [a, b],
    lookIdles: { [b]: 'dnd5e:activities:arms-folded' },
  };
  expect(validateCastRoles([role])).toEqual([role]);
  expect(availableRoleLook([role], role.id, b)).toBe(true);
  for (const [ref, activity] of [
    [a, 'dnd5e:activities:arms-folded'],
    [b, 'dnd5e:activities:walk'],
    [b, 'dnd5e:activities:retired'],
  ] as const) {
    const invalid = { ...role, lookIdles: { [ref]: activity } };
    expect(availableRoleLook([invalid], role.id, ref)).toBe(false);
  }
  expect(() => validateCastRoles([{ ...role, lookRefs: [a] }])).toThrow(
    /lookIdles/
  );
  expect(() =>
    validateCastRoles([{ ...role, lookIdles: { [b]: 'bogus' } }])
  ).toThrow(/lookIdles/);
});
it('deals published looks without replacement and refills an empty deck', () => {
  const refs = [a, b];
  const first = dealLook(refs, [], () => 0);
  expect(first).toEqual({ appearanceRef: a, remaining: [b] });
  expect(dealLook(refs, first.remaining, () => 0).appearanceRef).toBe(b);
  expect(dealLook([a], [], () => 0).appearanceRef).toBe(a);
  expect(refs).toEqual([a, b]);
  expect(() => dealLook([], [], () => 0)).toThrow(/empty/i);
});
it('keeps unpublished looks visible but refuses stale or unavailable choices', () => {
  const role = { id: 'court', name: 'Court', lookRefs: [a, missing] };
  expect(availableRoleLook([role], role.id, a)).toBe(true);
  expect(availableRoleLook([role], role.id, b)).toBe(false);
  expect(availableRoleLook([role], role.id, missing)).toBe(false);
  expect(availableRoleLook([], role.id, a)).toBe(false);
  expect(() => dealLook(role.lookRefs, [], () => 0)).toThrow(/unavailable/i);
  expect(() => dealLook([a], [b], () => 0)).toThrow(/changed/i);
});
