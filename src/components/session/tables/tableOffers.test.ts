import { TableMoveSend } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { describe, expect, it } from 'vitest';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BETWEEN_HANDS,
  BO,
  DOV,
  offer,
  offers,
  withTurnCheat,
} from './tables.test-fixtures';
import { sittableGuards, tableControls } from './tableState';

const S = TableMoveSend;

describe('tableControls from the server offers', () => {
  it('offers only what the server offered: positive first, then none', () => {
    // Positive first: the server lists roll, so the list can hold something.
    expect(
      tableControls(BETWEEN_HANDS, ANA, [], false, offers(offer(S.ROLL))).roll
    ).toBe(true);
    // Not listed: nothing, whatever the table's own state would allow today.
    expect(
      tableControls(BETWEEN_HANDS, ANA, [], false, offers(offer(S.LEAVE))).deal
    ).toBe(false);
    const none = tableControls(BETWEEN_HANDS, ANA, [], false, offers());
    expect(none.deal).toBe(false);
    expect(none.roll).toBe(false);
    expect(none.watch).toBe(false);
    expect(none.keep).toBe(false);
    expect(none.turn).toBeNull();
    expect(none.sitOut).toBeNull();
    expect(none.leave).toBe(false);
  });

  it('draws deal, watch, sit out and leave exactly when they are listed', () => {
    const c = tableControls(
      BETWEEN_HANDS,
      ANA,
      [],
      false,
      offers(offer(S.DEAL), offer(S.WATCH), offer(S.SIT_OUT), offer(S.LEAVE))
    );
    expect(c.deal).toBe(true);
    expect(c.watch).toBe(true);
    expect(c.sitOut).toEqual({ label: 'Sit out', out: true });
    expect(c.leave).toBe(true);
  });

  it('SIT_IN is the sit-out request with out false', () => {
    const c = tableControls(
      BETWEEN_HANDS,
      ANA,
      [],
      false,
      offers(offer(S.SIT_IN))
    );
    expect(c.sitOut).toEqual({ label: 'Deal me in', out: false });
  });

  it('a value the client does not know draws nothing', () => {
    const c = tableControls(
      ANA_ACTIVE,
      ANA,
      [0],
      false,
      offers(offer(0), offer(99), offer(S.LEAVE))
    );
    expect(c.leave).toBe(true);
    expect(c.deal).toBe(false);
    expect(c.roll).toBe(false);
    expect(c.keep).toBe(false);
    expect(c.sitOut).toBeNull();
  });

  it("keep needs the offer's at_least, and 0 is no minimum, never keep none", () => {
    const at2 = offers(offer(S.KEEP, { atLeast: 2 }));
    expect(tableControls(ANA_ACTIVE, ANA, [0], false, at2).keep).toBe(false);
    expect(tableControls(ANA_ACTIVE, ANA, [0, 1], false, at2).keep).toBe(true);
    const none = offers(offer(S.KEEP, { atLeast: 0 }));
    expect(tableControls(ANA_ACTIVE, ANA, [], false, none).keep).toBe(false);
    expect(tableControls(ANA_ACTIVE, ANA, [3], false, none).keep).toBe(true);
    // The game's own keepAtLeast (1 here) is not read when offers are present.
    expect(
      tableControls(ANA_ACTIVE, ANA, [0], false, offers(offer(S.LEAVE))).keep
    ).toBe(false);
  });

  it("a cheat's dice and faces are the offer's, its name the server's, uses_left absent or a number", () => {
    const t = withTurnCheat(ANA_UNDER_CUP);
    const limited = tableControls(
      t,
      ANA,
      [],
      false,
      offers(
        offer(S.TURN, {
          move: 'palm',
          skill: 'dnd5e:skill:sleight-of-hand',
          pieces: [1, 3],
          faces: [2, 4, 5],
          usesLeft: 2,
        })
      )
    );
    expect(limited.turn).toEqual({
      skill: 'dnd5e:skill:sleight-of-hand',
      move: 'palm',
      pieces: [1, 3],
      faces: [2, 4, 5],
      usesLeft: 2,
    });
    const unlimited = tableControls(
      t,
      ANA,
      [],
      false,
      offers(offer(S.TURN, { move: 'palm', pieces: [0], faces: [1] }))
    );
    expect(unlimited.turn?.usesLeft).toBeUndefined();
    // No cheat offered: none drawn, even though the table's own list names one.
    expect(
      tableControls(t, ANA, [], false, offers(offer(S.LEAVE))).turn
    ).toBeNull();
    // Present and 0 left is a stale offer: nothing is drawn.
    expect(
      tableControls(
        t,
        ANA,
        [],
        false,
        offers(offer(S.TURN, { pieces: [0], faces: [1], usesLeft: 0 }))
      ).turn
    ).toBeNull();
  });

  it('absent offers behave exactly as the table alone does today', () => {
    const c = tableControls(BETWEEN_HANDS, ANA, [], false, undefined);
    expect(c).toEqual(tableControls(BETWEEN_HANDS, ANA, []));
    expect(c.deal).toBe(true);
    expect(c.leave).toBe(true);
    expect(c.sitOut).toEqual({ label: 'Sit out', out: true });
  });
});

describe('sittableGuards follows the server offers', () => {
  const offersFor = (o: ReturnType<typeof offers> | undefined) => () => o;
  it('a guard is sittable only while the server offers the sit; no offers keeps today’s rule', () => {
    expect(
      [
        ...sittableGuards(
          [BETWEEN_HANDS],
          'pc-new',
          offersFor(offers(offer(S.SIT)))
        ),
      ].sort()
    ).toEqual([BO, DOV]); // positive first
    expect(
      sittableGuards(
        [BETWEEN_HANDS],
        'pc-new',
        offersFor(offers(offer(S.LEAVE)))
      ).size
    ).toBe(0);
    expect(
      sittableGuards([BETWEEN_HANDS], 'pc-new', offersFor(offers())).size
    ).toBe(0);
    expect(
      sittableGuards([BETWEEN_HANDS], 'pc-new', offersFor(undefined)).size
    ).toBe(2);
  });
});
