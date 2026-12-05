import { create } from '@bufbuild/protobuf';
import {
  GameTableSchema,
  TableCheatSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { describe, expect, it } from 'vitest';
import {
  replaceTable,
  seatedTableOf,
  sittableGuards,
  tableControls,
  tableOfGuard,
} from './tableState';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BETWEEN_HANDS,
  BETWEEN_HANDS_WITH_RESULT,
  BO,
  BO_UNDER_CUP,
  DOV,
  GUARD_ACTIVE,
  withSeatFlags,
  withTurnCheat,
} from './tables.test-fixtures';

function withKeepAtLeast(table: typeof ANA_ACTIVE, keepAtLeast: number) {
  return create(GameTableSchema, {
    ...table,
    game: { ...table.game!, keepAtLeast },
  });
}

describe('tableState', () => {
  it('replaceTable replaces by id in place and appends an unknown table', () => {
    const other = create(GameTableSchema, { id: 'x' });
    const list = [other, BETWEEN_HANDS];
    const replaced = replaceTable(list, ANA_ACTIVE);
    expect(replaced).toEqual([other, ANA_ACTIVE]);
    expect(list[1]).toBe(BETWEEN_HANDS);
    expect(replaceTable([other], ANA_ACTIVE)).toEqual([other, ANA_ACTIVE]);
  });

  it('seatedTableOf finds a player seat and never a guard seat', () => {
    expect(seatedTableOf([BETWEEN_HANDS], ANA)).toBe(BETWEEN_HANDS);
    expect(seatedTableOf([BETWEEN_HANDS], BO)).toBeUndefined();
  });

  it('tableOfGuard finds the guard table', () => {
    expect(tableOfGuard([BETWEEN_HANDS], DOV)).toBe(BETWEEN_HANDS);
    expect(tableOfGuard([BETWEEN_HANDS], ANA)).toBeUndefined();
  });

  it('sittableGuards is every guard, and empty once the viewer is seated', () => {
    expect([...sittableGuards([BETWEEN_HANDS], 'pc-new')].sort()).toEqual([
      BO,
      DOV,
    ]);
    expect(sittableGuards([BETWEEN_HANDS], ANA).size).toBe(0);
  });

  describe('tableControls', () => {
    it('between hands', () => {
      const c = tableControls(BETWEEN_HANDS, ANA, []);
      expect(c).toEqual({
        deal: true,
        dealLabel: 'Deal',
        watch: false,
        turn: null,
        dealNote: null,
        roll: false,
        keep: false,
        sitOut: { label: 'Sit out', out: true },
        leave: true,
      });
    });
    it('dealLabel is Deal the next hand only between hands with a result', () => {
      expect(tableControls(BETWEEN_HANDS, ANA, []).dealLabel).toBe('Deal');
      expect(tableControls(BETWEEN_HANDS_WITH_RESULT, ANA, []).dealLabel).toBe(
        'Deal the next hand'
      );
      const dealt = create(GameTableSchema, {
        ...ANA_ACTIVE,
        lastHand: BETWEEN_HANDS_WITH_RESULT.lastHand,
      });
      expect(tableControls(dealt, ANA, []).dealLabel).toBe('Deal');
    });

    it('while behind, the greyed Deal keeps its plain label', () => {
      expect(
        tableControls(BETWEEN_HANDS_WITH_RESULT, ANA, [], true).dealLabel
      ).toBe('Deal');
      expect(
        tableControls(BETWEEN_HANDS_WITH_RESULT, ANA, [], false).dealLabel
      ).toBe('Deal the next hand');
    });

    it('Keep is live with a die picked, shown or under my cup (it lifts the cup first), and Roll is off under it', () => {
      expect(tableControls(ANA_ACTIVE, ANA, [0]).keep).toBe(true);
      const cupped = tableControls(ANA_UNDER_CUP, ANA, [0]);
      expect(cupped.keep).toBe(true);
      expect(tableControls(ANA_UNDER_CUP, ANA, []).keep).toBe(false); // nothing picked
      expect(cupped.roll).toBe(false);
    });

    it('your turn, nothing picked', () => {
      const c = tableControls(ANA_ACTIVE, ANA, []);
      expect([c.deal, c.roll, c.keep]).toEqual([false, false, false]);
    });
    it('your turn, one picked', () => {
      expect(tableControls(ANA_ACTIVE, ANA, [1]).keep).toBe(true);
    });
    it("a guard's turn", () => {
      const c = tableControls(GUARD_ACTIVE, ANA, [0]);
      expect([c.deal, c.roll, c.keep]).toEqual([false, false, false]);
    });
    it('keepAtLeast 2 needs two picks', () => {
      const t = withKeepAtLeast(ANA_ACTIVE, 2);
      expect(tableControls(t, ANA, [1]).keep).toBe(false);
      expect(tableControls(t, ANA, [1, 2]).keep).toBe(true);
    });
    it('keepAtLeast 2 with one die left keeps that die', () => {
      const t = create(GameTableSchema, {
        ...withKeepAtLeast(ANA_ACTIVE, 2),
        hand: {
          ...ANA_ACTIVE.hand!,
          seats: ANA_ACTIVE.hand!.seats.map((s) =>
            s.memberId === ANA ? { ...s, rolled: [5] } : s
          ),
        },
      });
      expect(tableControls(t, ANA, [0]).keep).toBe(true);
    });
    it('nothing showing means roll', () => {
      const t = create(GameTableSchema, {
        ...ANA_ACTIVE,
        hand: {
          ...ANA_ACTIVE.hand!,
          seats: ANA_ACTIVE.hand!.seats.map((s) =>
            s.memberId === ANA ? { ...s, rolled: [] } : s
          ),
        },
      });
      expect(tableControls(t, ANA, []).roll).toBe(true);
    });
    it('sitting out offers Deal me in', () => {
      const t = create(GameTableSchema, {
        ...BETWEEN_HANDS,
        seats: BETWEEN_HANDS.seats.map((s) =>
          s.memberId === ANA ? { ...s, sittingOut: true } : s
        ),
      });
      expect(tableControls(t, ANA, []).sitOut).toEqual({
        label: 'Deal me in',
        out: false,
      });
    });
  });
});

describe('tableControls, watch and turn', () => {
  it('offers Watch once per hand while dealt in', () => {
    expect(tableControls(ANA_ACTIVE, ANA, []).watch).toBe(true);
    // Not between hands, and not once my seat says I am watching.
    expect(tableControls(BETWEEN_HANDS, ANA, []).watch).toBe(false);
    expect(
      tableControls(withSeatFlags(ANA_ACTIVE, ANA, { watching: true }), ANA, [])
        .watch
    ).toBe(false);
    // Not dealt in: a viewer with no seat in the hand.
    expect(tableControls(ANA_ACTIVE, 'pc-stranger', []).watch).toBe(false);
  });

  it("reads only my own seat's flags: another seat watching or turned changes nothing for me", () => {
    const flagged = withSeatFlags(ANA_ACTIVE, BO, {
      watching: true,
      turned: true,
    });
    expect(tableControls(flagged, ANA, []).watch).toBe(true);
    const cupped = withSeatFlags(withTurnCheat(ANA_UNDER_CUP), BO, {
      turned: true,
    });
    expect(tableControls(cupped, ANA, []).turn).toEqual({
      skill: 'dnd5e:skill:sleight-of-hand',
    });
  });

  it('turn is offered only under my own cup, when the table allows a turn, and once', () => {
    const offer = tableControls(withTurnCheat(ANA_UNDER_CUP), ANA, []).turn;
    expect(offer).toEqual({ skill: 'dnd5e:skill:sleight-of-hand' });
    // The table allows no cheat.
    expect(tableControls(ANA_UNDER_CUP, ANA, []).turn).toBeNull();
    // A cheat of another kind is not a turn.
    expect(
      tableControls(
        create(GameTableSchema, {
          ...ANA_UNDER_CUP,
          cheats: [create(TableCheatSchema, { name: 'Mark', kind: 'mark' })],
        }),
        ANA,
        []
      ).turn
    ).toBeNull();
    // Outside my cup.
    expect(tableControls(withTurnCheat(ANA_ACTIVE), ANA, []).turn).toBeNull();
    // Another seat's cup is not mine.
    expect(tableControls(withTurnCheat(BO_UNDER_CUP), ANA, []).turn).toBeNull();
    // Having turned once does not hide it when no limit is written.
    expect(
      tableControls(
        withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, { turned: true }),
        ANA,
        []
      ).turn
    ).not.toBeNull();
  });

  it('turn stays offered under the limit and goes at it', () => {
    const left = (n: number | undefined) =>
      tableControls(
        withSeatFlags(withTurnCheat(ANA_UNDER_CUP), ANA, {
          turned: true,
          ...(n === undefined ? {} : { turnsLeft: n }),
        }),
        ANA,
        []
      ).turn;
    expect(left(2)).not.toBeNull(); // positive first
    expect(left(1)).not.toBeNull();
    expect(left(0)).toBeNull();
    expect(left(undefined)).not.toBeNull(); // no limit written: always
  });

  it("another seat's turns left are not mine", () => {
    const flagged = withSeatFlags(withTurnCheat(ANA_UNDER_CUP), BO, {
      turnsLeft: 0,
    });
    expect(tableControls(flagged, ANA, []).turn).not.toBeNull();
  });
});

describe('a table that leaves my list (the sight ruling)', () => {
  it('the table panel opens only for a seated player, never for an onlooker', () => {
    // Positive first: a seated player has a table to show.
    expect(seatedTableOf([ANA_ACTIVE], ANA)?.id).toBe(ANA_ACTIVE.id);
    // An onlooker who can see the table has it listed but no seat: no panel.
    expect(seatedTableOf([ANA_ACTIVE], 'pc-onlooker')).toBeUndefined();
  });

  it('the Sit offer follows the list: it goes when the table leaves, and returns when it is listed again', () => {
    const listed = sittableGuards([BETWEEN_HANDS], 'pc-onlooker');
    expect(listed.size).toBeGreaterThan(0); // positive first
    expect(sittableGuards([], 'pc-onlooker').size).toBe(0); // walked out of sight
    expect(sittableGuards([BETWEEN_HANDS], 'pc-onlooker').size).toBe(
      listed.size
    ); // back in sight
  });

  it('a seated player is unaffected: the table stays theirs while it is listed', () => {
    expect(seatedTableOf([BETWEEN_HANDS, ANA_ACTIVE], ANA)?.id).toBe(
      ANA_ACTIVE.id
    );
    expect(sittableGuards([ANA_ACTIVE], ANA).size).toBe(0);
  });
});
