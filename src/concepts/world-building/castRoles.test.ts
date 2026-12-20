import { expect, it } from 'vitest';
import { availableRoleLook, dealLook } from './castRoles';
const a = 'dnd5e:npcs:village:male-01',
  b = 'dnd5e:npcs:kingdom:merchant-01';
const missing = 'dnd5e:npcs:village:retired';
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
