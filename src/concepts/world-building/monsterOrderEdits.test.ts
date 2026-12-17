import { describe, expect, it } from 'vitest';
import {
  addMonsterAnswerEntry,
  addMonsterHold,
  addMonsterWeapon,
  moveMonsterWeapon,
  normalizeBinding,
  patchMonsterAnswerEntry,
  removeMonsterAnswerEntry,
  removeMonsterHold,
  removeMonsterWeapon,
  setMonsterArrives,
  setMonsterTemper,
  withBinding,
} from './monsterOrderEdits';
import {
  createRoomDraft,
  parseRoomDraftJson,
  placeRoomMonster,
  stringifyRoomDraft,
  type RoomMonsterBinding,
} from './roomDraft';
import { createEmptyScene } from './sceneState';

const SHORTBOW = 'dnd5e:weapons:shortbow';
const SCIMITAR = 'dnd5e:weapons:scimitar';
const SWORDSWORD = 'dnd5e:weapons:shortsword';

/** The room the slice's own example needs: two goblins, one of which is an
 * archer and one a warrior. */
function roomWithTwoGoblins() {
  const base = createRoomDraft(createEmptyScene('scene-orders'), 'room-orders');
  return placeRoomMonster(
    placeRoomMonster(base, {
      id: 'goblin-1',
      ref: 'dnd5e:monsters:goblin',
      startingCell: { location: { q: 1, r: 0 } },
    }),
    {
      id: 'goblin-2',
      ref: 'dnd5e:monsters:goblin',
      startingCell: { location: { q: 2, r: 0 } },
    }
  );
}

describe('normalizeBinding — absence is the only empty representation', () => {
  it('drops an empty weapon list, an empty table and an empty temper', () => {
    expect(
      normalizeBinding({ weapons: [], on: {}, temper: '' })
    ).toBeUndefined();
  });

  it('keeps exactly what is authored', () => {
    expect(
      normalizeBinding({ weapons: [SCIMITAR], on: {}, temper: '' })
    ).toEqual({ weapons: [SCIMITAR] });
  });

  it('a binding with nothing left is undefined, never {}', () => {
    expect(normalizeBinding({})).toBeUndefined();
  });

  /* A NAMED ROOT TABLE SURVIVES NORMALIZATION (rpg-dnd5e-web#1201).
   *
   * `table` is not an override that can be empty: it is a REFERENCE, and a
   * reference has no "empty" state — it either names a table or is absent. So
   * it is the one key here that is kept verbatim rather than dropped when the
   * rest of the block is thin.
   *
   * THIS TEST EXISTS BECAUSE THE KEY WAS SILENTLY LOST. `normalizeBinding`
   * normalized `on`, `temper`, `weapons`, `holds` and `arrives` and simply
   * forgot `table`; `BINDING_KEYS` and the reader both accept it, so a binding
   * authored with a named table READ fine and then lost the name the moment
   * any orders edit ran through this function — add a trigger, change the
   * temper, remove a hold. The mutation that proves it: delete the
   * `next.table` case in `normalizeBinding` and this test fails. */
  it('keeps a named root table, which is a reference and has no empty state', () => {
    expect(normalizeBinding({ table: 'goblin-drill' })).toEqual({
      table: 'goblin-drill',
    });
    expect(
      normalizeBinding({ table: 'goblin-drill', weapons: [SCIMITAR] })
    ).toEqual({ table: 'goblin-drill', weapons: [SCIMITAR] });
  });

  it('an empty table name is dropped, because a name that names nothing is not a reference', () => {
    expect(normalizeBinding({ table: '' })).toBeUndefined();
  });
});

describe('withBinding — the map level, which the caller owns', () => {
  it('sets one creature without disturbing another', () => {
    const map = withBinding(undefined, 'goblin-1', { temper: 'coward' });
    expect(map).toEqual({ 'goblin-1': { temper: 'coward' } });
    expect(withBinding(map, 'goblin-2', { weapons: [SWORDSWORD] })).toEqual({
      'goblin-1': { temper: 'coward' },
      'goblin-2': { weapons: [SWORDSWORD] },
    });
  });

  it('deletes the entry when its last order is cleared', () => {
    expect(
      withBinding({ 'goblin-1': { temper: 'coward' } }, 'goblin-1', {})
    ).toBeUndefined();
  });

  it('an emptied map becomes undefined, so the key is omitted rather than written as {}', () => {
    expect(withBinding({}, 'goblin-1', undefined)).toBeUndefined();
  });
});

describe('the weapon list — ORDER IS THE POINT', () => {
  it('appends rather than displacing, so the author keeps control of order', () => {
    const binding = addMonsterWeapon(
      addMonsterWeapon(undefined, SHORTBOW),
      SCIMITAR
    );
    expect(binding?.weapons).toEqual([SHORTBOW, SCIMITAR]);
  });

  it('moves a weapon — the control that authors "draws the scimitar when cornered"', () => {
    const binding: RoomMonsterBinding = { weapons: [SHORTBOW, SCIMITAR] };
    expect(moveMonsterWeapon(binding, 1, 0)?.weapons).toEqual([
      SCIMITAR,
      SHORTBOW,
    ]);
    expect(moveMonsterWeapon(binding, 0, 1)?.weapons).toEqual([
      SCIMITAR,
      SHORTBOW,
    ]);
  });

  it('a refused move returns the binding UNTOUCHED, not an emptied creature', () => {
    const binding: RoomMonsterBinding = { weapons: [SHORTBOW, SCIMITAR] };
    expect(moveMonsterWeapon(binding, 0, 0)).toBe(binding);
    expect(moveMonsterWeapon(binding, 5, 0)).toBe(binding);
    expect(moveMonsterWeapon(binding, 0, 9)).toBe(binding);
    expect(moveMonsterWeapon(binding, -1, 0)).toBe(binding);
  });

  it('removing the last weapon drops the key, and the binding with it', () => {
    expect(removeMonsterWeapon({ weapons: [SHORTBOW] }, 0)).toBeUndefined();
  });

  it('removing one of three keeps the order of the rest', () => {
    const binding: RoomMonsterBinding = {
      weapons: [SHORTBOW, SCIMITAR, SWORDSWORD],
    };
    expect(removeMonsterWeapon(binding, 1)?.weapons).toEqual([
      SHORTBOW,
      SWORDSWORD,
    ]);
  });

  it('clearing the weapons keeps a temper that is still authored', () => {
    expect(
      removeMonsterWeapon({ weapons: [SHORTBOW], temper: 'coward' }, 0)
    ).toEqual({ temper: 'coward' });
  });
});

describe('temper — ONE word, never a mix', () => {
  it('sets one word and clears back to absence', () => {
    expect(setMonsterTemper(undefined, 'coward')).toEqual({ temper: 'coward' });
    expect(setMonsterTemper({ temper: 'coward' }, undefined)).toBeUndefined();
  });

  it('clearing the temper keeps a weapon list that is still authored', () => {
    expect(
      setMonsterTemper({ weapons: [SHORTBOW], temper: 'coward' }, undefined)
    ).toEqual({ weapons: [SHORTBOW] });
  });
});

describe("the creature's own table", () => {
  it('adds an entry defaulted from the one vocabulary declaration', () => {
    const binding = addMonsterAnswerEntry(undefined, 'time');
    expect(binding?.on?.time).toHaveLength(1);
  });

  it('drops a trigger when its last entry goes — an empty entry list is never valid', () => {
    expect(
      removeMonsterAnswerEntry({ on: { time: [{ hold: {} }] } }, 'time', 0)
    ).toBeUndefined();
  });

  it('keeps the other triggers when one is emptied', () => {
    const next = removeMonsterAnswerEntry(
      { on: { time: [{ hold: {} }], sunrise: [{ flee: {} }] } },
      'time',
      0
    );
    expect(next?.on?.time).toBeUndefined();
    expect(next?.on?.sunrise).toHaveLength(1);
  });

  it('patches one entry by index, and refuses an out-of-range index', () => {
    const binding: RoomMonsterBinding = {
      on: { time: [{ hold: {} }, { flee: {} }] },
    };
    expect(
      patchMonsterAnswerEntry(binding, 'time', 1, { attack: 'enemy' })?.on
        ?.time?.[1]
    ).toEqual({ attack: 'enemy' });
    expect(patchMonsterAnswerEntry(binding, 'time', 7, {})).toBe(binding);
  });
});

// ---------------------------------------------------------------------------
// The proof that matters: what the editor produces, the encoder ACCEPTS.
// ---------------------------------------------------------------------------

describe('what the panel produces, the encoder accepts', () => {
  it('the state the panel must never write is one the encoder REFUSES', () => {
    // This is why `normalizeBinding` exists rather than being tidiness: an
    // author who empties a weapon list would otherwise publish this and be
    // refused by name.
    const draft = roomWithTwoGoblins();
    (draft.room as unknown as Record<string, unknown>).monsterBindings = {
      'goblin-1': { weapons: [] },
    };
    expect(() => stringifyRoomDraft(draft)).toThrow(/weapons is empty/);
  });

  it('an authored creature round-trips with its WEAPON ORDER intact', () => {
    const draft = roomWithTwoGoblins();
    let archer: RoomMonsterBinding | undefined;
    archer = addMonsterWeapon(archer, SHORTBOW);
    archer = addMonsterWeapon(archer, SCIMITAR);
    archer = setMonsterTemper(archer, 'coward');
    archer = addMonsterAnswerEntry(archer, 'time');
    draft.room.monsterBindings = withBinding(undefined, 'goblin-1', archer);

    const json = stringifyRoomDraft(draft);
    const roundTrip = parseRoomDraftJson(json);
    // The archer's order survives verbatim — it is what the driver reads.
    expect(roundTrip.room.monsterBindings?.['goblin-1'].weapons).toEqual([
      SHORTBOW,
      SCIMITAR,
    ]);
    expect(roundTrip.room.monsterBindings?.['goblin-1'].temper).toBe('coward');
    // The warrior overrides nothing, so it has NO entry at all.
    expect(Object.keys(roundTrip.room.monsterBindings ?? {})).toEqual([
      'goblin-1',
    ]);
  });

  it('a creature emptied back to nothing publishes, and leaves no key behind', () => {
    const draft = roomWithTwoGoblins();
    let binding: RoomMonsterBinding | undefined = addMonsterWeapon(
      undefined,
      SHORTBOW
    );
    draft.room.monsterBindings = withBinding(undefined, 'goblin-1', binding);
    expect(draft.room.monsterBindings).toBeDefined();

    // Remove the only weapon: nothing is authored for this creature any more.
    binding = removeMonsterWeapon(binding, 0);
    const emptied = withBinding(
      draft.room.monsterBindings,
      'goblin-1',
      binding
    );
    expect(emptied).toBeUndefined();
    if (emptied === undefined) delete draft.room.monsterBindings;
    else draft.room.monsterBindings = emptied;

    const json = stringifyRoomDraft(draft);
    expect(json).not.toContain('monsterBindings');
    expect(() => parseRoomDraftJson(json)).not.toThrow();
  });
});

describe('a creature’s reserve and holdings facts (web#1176)', () => {
  // THE PRICED CHECKS WERE TESTED HERE AND ARE GONE (rpg-dnd5e-web#1201): a
  // check is a property of INTERACTING WITH AN NPC, and a hostile monster is
  // not one. See `RoomMonsterInteraction` in `roomDraft.ts`.

  it('adds and removes held records without duplicating one', () => {
    let binding: RoomMonsterBinding | undefined = addMonsterHold(
      undefined,
      'cellar-lie'
    );
    binding = addMonsterHold(binding, 'vault-map');
    expect(binding?.holds).toEqual(['cellar-lie', 'vault-map']);
    // Holding the same record twice means nothing the second time.
    expect(addMonsterHold(binding, 'cellar-lie')).toBe(binding);
    binding = removeMonsterHold(binding, 'cellar-lie');
    expect(binding?.holds).toEqual(['vault-map']);
    // The last one goes: the key is deleted, not written as an empty list.
    expect(removeMonsterHold(binding, 'vault-map')).toBeUndefined();
  });

  it('sets and clears the reserve predicate that holds a creature out of the run', () => {
    const binding: RoomMonsterBinding | undefined = setMonsterArrives(
      undefined,
      {
        fact: 'cellar-is-clear',
      }
    );
    expect(binding?.arrives).toEqual({ fact: 'cellar-is-clear' });
    // Clearing it returns the creature to the first frame — and with nothing
    // else authored, that is the authored state "none", not an empty block.
    expect(setMonsterArrives(binding, undefined)).toBeUndefined();
    // A reserve on a creature that already has orders keeps them.
    const withOrders = addMonsterWeapon(undefined, SHORTBOW);
    expect(setMonsterArrives(withOrders, { round: 6 })).toEqual({
      weapons: [SHORTBOW],
      arrives: { round: 6 },
    });
  });

  it('a creature emptied back to nothing still publishes, with the new fields too', () => {
    const draft = roomWithTwoGoblins();
    let binding: RoomMonsterBinding | undefined = addMonsterHold(
      undefined,
      'cellar-lie'
    );
    binding = setMonsterArrives(binding, { fact: 'cellar-is-clear' });
    draft.room.monsterBindings = withBinding(undefined, 'goblin-1', binding);

    // Remove every authored fact, one at a time.
    binding = removeMonsterHold(binding, 'cellar-lie');
    binding = setMonsterArrives(binding, undefined);
    const emptied = withBinding(
      draft.room.monsterBindings,
      'goblin-1',
      binding
    );
    expect(emptied).toBeUndefined();
    if (emptied === undefined) delete draft.room.monsterBindings;
    else draft.room.monsterBindings = emptied;

    const json = stringifyRoomDraft(draft);
    expect(json).not.toContain('monsterBindings');
    expect(() => parseRoomDraftJson(json)).not.toThrow();
  });
});
