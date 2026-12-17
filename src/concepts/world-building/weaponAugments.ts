/**
 * Ordered weapon additions and removals on a stat block or a placement.
 * The engine starts with the rulebook weapons, then applies the stat block's
 * replacement and augments, then the placement's replacement and augments.
 * The studio carries the ordered refs without resolving the final list or
 * checking catalog membership.
 */
import { DND5E_WEAPON_REF_RE, parseRef } from '@/utils/refs';
import { normalizeBinding } from './monsterOrderEdits';
import type { RoomMonsterBinding } from './roomDraft';

export type WeaponAugmentKey = 'addWeapons' | 'removeWeapons';

/** A placement or stat block can name only full weapon refs here. */
export function weaponRefRefusal(ref: string): string | null {
  const text = ref.trim();
  if (DND5E_WEAPON_REF_RE.test(text)) return null;
  if (!parseRef(text)) return `"${text}" is not a ref.`;
  return `"${text}" is not a weapon: use dnd5e:weapons:<id>`;
}

/** The first staged ref the grammar refuses, with its list and index, so the
 * form can land on the field. */
export function firstWeaponRefRefusal(
  lists: Partial<Record<WeaponAugmentKey, readonly string[]>>
): { key: WeaponAugmentKey; index: number; message: string } | null {
  for (const key of ['addWeapons', 'removeWeapons'] as const) {
    const refs = lists[key] ?? [];
    for (let index = 0; index < refs.length; index += 1) {
      const message = weaponRefRefusal(refs[index]);
      if (message) return { key, index, message };
    }
  }
  return null;
}

/** Replace one placement's additions or removals. An empty list is the authored
 * state "none" and drops the key, as `normalizeBinding` does for `weapons`. */
export function setMonsterWeaponAugment(
  binding: RoomMonsterBinding | undefined,
  key: WeaponAugmentKey,
  refs: readonly string[]
): RoomMonsterBinding | undefined {
  return normalizeBinding({ ...(binding ?? {}), [key]: [...refs] });
}

/** Move one entry of an ordered list; an out-of-range or no-op move returns
 * the list unchanged. */
export function moveRef(
  refs: readonly string[],
  from: number,
  to: number
): readonly string[] {
  if (from === to || from < 0 || to < 0) return refs;
  if (from >= refs.length || to >= refs.length) return refs;
  const next = [...refs];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
