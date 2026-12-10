import { formatMoney } from '@/utils/money';
import { create } from '@bufbuild/protobuf';
import {
  ActSchema,
  Family,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  GameTableSchema,
  TableHandResultSchema,
  TableMoveSend,
  TableWordFormsSchema,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeAct } from '../combat-experience/describeAct';
import { TableHands } from './TableHands';
import { TablePanel } from './TablePanel';
import { authorStepLine, tableStepWord } from './tableAuthorLine';
import { resultWords } from './tableResult';
import { tableStepLine } from './tableStepLine';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BETWEEN_HANDS,
  BETWEEN_HANDS_WITH_RESULT,
  BO,
  DOV,
  NAMES,
  offer,
  offers,
  RESULT_TIE,
  RESULT_VOIDED,
  withTurnCheat,
} from './tables.test-fixtures';

afterEach(cleanup);

const f = (one: string, many = '', a = '') =>
  create(TableWordFormsSchema, { one, many, a });
/** The contest's words (placeholders of ours). */
const CONTEST = {
  pot: f('kitty'),
  hand: f('round', 'rounds', 'a round'),
  button: f('first pour'),
  turn: f('go'),
};
const withWords = (table: GameTable, words = CONTEST): GameTable =>
  create(GameTableSchema, { ...table, game: { ...table.game!, words } });
const name = (id: string) => NAMES.get(id) ?? id;

function panel(table: GameTable, over: Record<string, unknown> = {}) {
  return render(
    <TablePanel
      table={table}
      viewerMember={ANA}
      memberNames={NAMES}
      playing={null}
      busy={false}
      onMove={() => {}}
      {...over}
    />
  );
}
const text = () => screen.getByTestId('table-panel').textContent ?? '';

describe('the table says the game’s words, and today’s with none (rpg-project#1716)', () => {
  it('the money line and the status line (between hands, a result, settling, a go)', () => {
    panel(withWords(BETWEEN_HANDS_WITH_RESULT));
    expect(text()).toContain('Stake 2 sp a round');
    expect(text()).toContain('Rounds played 2');
    expect(text()).toContain('Round 3 is over');
    cleanup();
    panel(withWords(BETWEEN_HANDS));
    expect(screen.getByTestId('table-status').textContent).toBe(
      'Between rounds: any seated player can deal'
    );
    cleanup();
    panel(withWords(ANA_ACTIVE));
    expect(text()).toContain('Kitty 1 ep 1 sp'); // positive: the pot, capitalised, a part of the money line
    expect(screen.getByTestId('table-status').textContent).toBe('Your go');
    cleanup();
    panel(
      withWords(
        create(GameTableSchema, {
          ...ANA_ACTIVE,
          hand: { ...ANA_ACTIVE.hand!, activeMemberId: BO },
        })
      )
    );
    expect(screen.getByTestId('table-status').textContent).toBe("Bo's go");
    cleanup();
    panel(
      withWords(
        create(GameTableSchema, {
          ...ANA_ACTIVE,
          hand: { ...ANA_ACTIVE.hand!, activeMemberId: '' },
        })
      )
    );
    expect(screen.getByTestId('table-status').textContent).toBe(
      'The round is settling'
    );
  });

  it('a carried pot', () => {
    panel(
      withWords(create(GameTableSchema, { ...BETWEEN_HANDS, carryCopper: 120 }))
    );
    expect(text()).toContain(`Carried to the next kitty ${formatMoney(120)}`);
  });

  it('the seat badges', () => {
    panel(withWords(ANA_ACTIVE));
    expect(screen.getByTestId(`table-seat-${DOV}`).textContent).toContain(
      'First pour'
    );
    expect(screen.getByTestId(`table-seat-${ANA}`).textContent).toContain('Go');
    expect(screen.getByTestId(`table-seat-${BO}`).textContent).not.toContain(
      'Button'
    );
    expect(screen.getByTestId('table-panel').textContent).not.toContain(
      'Not in this hand'
    );
  });

  it('the Deal label and the watch mark', () => {
    panel(withWords(BETWEEN_HANDS_WITH_RESULT), {
      answer: {
        offers: offers(offer(TableMoveSend.DEAL)),
        arrivedAt: 0,
        seq: 1,
        watchingNext: true,
      },
    });
    expect(
      screen.getByRole('button', { name: 'Deal the next round' })
    ).toBeTruthy();
    expect(screen.getByTestId('table-watching-next').textContent).toBe(
      'Watching the next round'
    );
  });

  it('the count of turns left, with one offer, two, and none', () => {
    const cupped = withWords(withTurnCheat(ANA_UNDER_CUP));
    const turn = (move: string, usesLeft: number) =>
      offer(TableMoveSend.TURN, { move, pieces: [0], faces: [2], usesLeft });
    panel(cupped, {
      onTurn: vi.fn(),
      answer: { offers: offers(turn('palm', 2)), arrivedAt: 0, seq: 1 },
    });
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this round: 2'
    );
    cleanup();
    panel(cupped, {
      onTurn: vi.fn(),
      answer: {
        offers: offers(turn('palm', 2), turn('swap', 1)),
        arrivedAt: 0,
        seq: 1,
      },
    });
    expect(screen.getByTestId('table-turns-left-palm').textContent).toBe(
      'palm: Turns left this round: 2'
    );
    cleanup();
    const none = create(GameTableSchema, {
      ...cupped,
      hand: {
        ...cupped.hand!,
        seats: cupped.hand!.seats.map((x) =>
          x.memberId === ANA ? { ...x, turnsLeft: 0 } : x
        ),
      },
    });
    panel(none, { onTurn: vi.fn() });
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'No turns left this round'
    );
    cleanup();
    panel(withTurnCheat(ANA_UNDER_CUP), {
      onTurn: vi.fn(),
      answer: { offers: offers(turn('palm', 2)), arrivedAt: 0, seq: 1 },
    });
    expect(screen.getByTestId('table-turns-left').textContent).toBe(
      'Turns left this hand: 2'
    );
  });

  it('the private heading', () => {
    panel(withWords(ANA_ACTIVE), {
      playing: create(TableStepActSchema, {
        kind: TableStepKind.SPOTTED,
        seatMemberId: BO,
        spotterMemberId: ANA,
      }),
    });
    expect(screen.getByText('Yours alone this round')).toBeTruthy();
    cleanup();
    panel(ANA_ACTIVE, {
      playing: create(TableStepActSchema, {
        kind: TableStepKind.SPOTTED,
        seatMemberId: BO,
        spotterMemberId: ANA,
      }),
    });
    expect(screen.getByText('Yours alone this hand')).toBeTruthy();
  });

  it('a table with no words draws every line as today', () => {
    panel(BETWEEN_HANDS_WITH_RESULT, {
      answer: {
        offers: offers(offer(TableMoveSend.DEAL)),
        arrivedAt: 0,
        seq: 1,
        watchingNext: true,
      },
    });
    expect(text()).toContain('Stake 2 sp a hand');
    expect(text()).toContain('Hands played 2');
    expect(text()).toContain('Hand 3 is over');
    expect(
      screen.getByRole('button', { name: 'Deal the next hand' })
    ).toBeTruthy();
    expect(screen.getByTestId('table-watching-next').textContent).toBe(
      'Watching the next hand'
    );
    cleanup();
    panel(ANA_ACTIVE);
    expect(text()).toContain('Pot 1 ep 1 sp');
    expect(screen.getByTestId('table-status').textContent).toBe('Your turn');
    expect(screen.getByTestId(`table-seat-${DOV}`).textContent).toContain(
      'Button'
    );
    expect(screen.getByTestId(`table-seat-${ANA}`).textContent).toContain(
      'Turn'
    );
  });

  it('a past hands list', () => {
    const read = vi.fn().mockResolvedValue(undefined);
    const mount = (words?: typeof CONTEST) => {
      const view = render(
        <TableHands
          tableId="t"
          source={{
            hands: () => [RESULT_TIE, RESULT_VOIDED],
            read,
            error: null,
          }}
          viewerMember={ANA}
          memberNames={NAMES}
          sides={6}
          dice
          words={words}
          playing={null}
          behind={false}
        />
      );
      const d = screen.getByTestId('table-hands') as HTMLDetailsElement;
      d.open = true;
      fireEvent(d, new Event('toggle'));
      return view;
    };
    mount(CONTEST);
    expect(screen.getByText('Rounds this sitting')).toBeTruthy();
    expect(screen.getByTestId('table-hand-4').textContent).toContain(
      'Round 4 · Dov and You · total 3 · kitty 6 ep 1 cp'.replace(
        '6 ep 1 cp',
        formatMoney(61)
      )
    );
    expect(
      within(screen.getByTestId('table-hand-5')).getByText(
        'No one took the kitty'
      )
    ).toBeTruthy();
    cleanup();
    mount(undefined);
    expect(screen.getByText('Hands this sitting')).toBeTruthy();
    expect(screen.getByTestId('table-hand-4').textContent).toContain(
      'Hand 4 · Dov and You · total 3 · pot'
    );
  });
});

describe('the step lines say the game’s words (rpg-project#1716)', () => {
  const stepOf = (
    kind: TableStepKind,
    init: object = {},
    table: GameTable | undefined = withWords(BETWEEN_HANDS)
  ) =>
    create(TableStepActSchema, {
      kind,
      seatMemberId: BO,
      amountCopper: 120,
      table,
      ...init,
    });
  const line = (kind: TableStepKind, init: object = {}, words = true) =>
    tableStepLine(
      stepOf(kind, init, words ? withWords(BETWEEN_HANDS) : BETWEEN_HANDS),
      name,
      { viewer: ANA }
    );

  it.each([
    [
      TableStepKind.SAT_OUT,
      'Bo sits out the next round',
      '',
      'Bo sits out the next hand',
    ],
    [
      TableStepKind.DEALT,
      'Bo deals a round',
      `Kitty ${formatMoney(120)}`,
      'Bo deals a hand',
    ],
    [TableStepKind.TURN, "Bo's go", '', "Bo's turn"],
    [TableStepKind.SETTLED, 'The round is over', '', 'The hand is over'],
    [
      TableStepKind.VOIDED,
      'No one takes the kitty',
      `${formatMoney(120)} carries to the next round`,
      'No one takes the pot',
    ],
    [
      TableStepKind.BUTTON,
      'The first pour passes to Bo',
      '',
      'The button passes to Bo',
    ],
  ])('%s', (kind, headline, detail, today) => {
    const named = line(kind);
    expect(named?.headline).toBe(headline);
    expect(named?.detail).toBe(detail);
    const plain = line(kind, {}, false);
    expect(plain?.headline).toBe(today);
  });

  it('the marker of a watch for the next hand', () => {
    const own = tableStepLine(
      stepOf(TableStepKind.WATCH_NEXT, { seatMemberId: ANA }),
      name,
      { viewer: ANA }
    );
    expect(own?.headline).toBe('You marked a watch for the next round');
  });

  it('a step with no table says today’s words', () => {
    const bare = tableStepLine(
      create(TableStepActSchema, {
        kind: TableStepKind.VOIDED,
        seatMemberId: BO,
        amountCopper: 120,
      }),
      name,
      { viewer: ANA }
    );
    expect(bare?.headline).toBe('No one takes the pot');
    expect(bare?.detail).toBe(`${formatMoney(120)} carries to the next hand`);
  });

  it('the event log reads the same words', () => {
    const act = create(ActSchema, {
      session: 's',
      id: 'a',
      family: Family.ACT,
      body: { case: 'tableStep', value: stepOf(TableStepKind.BUTTON) },
    });
    expect(
      describeAct(act, { viewerMember: ANA, memberNames: { [BO]: 'Bo' } })
        ?.headline
    ).toBe('The first pour passes to Bo');
  });
});

describe('a result says the game’s words (rpg-project#1716)', () => {
  const words = CONTEST;
  it('split, voided, the hand over, and a carry', () => {
    expect(
      resultWords(RESULT_TIE, BO, name, { dice: false, words }).headline
    ).toBe('Dov and Ana split the kitty, 3 sp each');
    expect(
      resultWords(RESULT_TIE, BO, name, { dice: false, words }).detail
    ).toBe(`${formatMoney(1)} carries to the next round`);
    expect(
      resultWords(RESULT_VOIDED, BO, name, { dice: false, words }).headline
    ).toBe('No one took the kitty');
    // today's words with no map
    expect(resultWords(RESULT_VOIDED, BO, name, { dice: false }).headline).toBe(
      'No one took the pot'
    );
    expect(resultWords(RESULT_TIE, BO, name, { dice: false }).headline).toBe(
      'Dov and Ana split the pot, 3 sp each'
    );
  });
});

describe('the studio says the game’s words (rpg-project#1716)', () => {
  const stepOf = (kind: TableStepKind, init: object = {}) =>
    create(TableStepActSchema, {
      kind,
      seatMemberId: BO,
      amountCopper: 120,
      table: withWords(BETWEEN_HANDS),
      ...init,
    });
  it('paid to the pot, a mark, a called-off hand, and the timeline words', () => {
    expect(
      authorStepLine(stepOf(TableStepKind.FINED, { payee: 'pot' }), name).detail
    ).toBe('paid to the kitty');
    expect(
      authorStepLine(stepOf(TableStepKind.WATCH_NEXT), name).headline
    ).toBe('Bo marks a watch for the next round');
    expect(
      authorStepLine(stepOf(TableStepKind.CALLED_OFF), name).headline
    ).toBe('The round is called off');
    expect(tableStepWord(TableStepKind.TURN, CONTEST)).toBe('go');
    expect(tableStepWord(TableStepKind.BUTTON, CONTEST)).toBe('first pour');
    // today's words
    expect(tableStepWord(TableStepKind.TURN)).toBe('turn');
    expect(tableStepWord(TableStepKind.BUTTON)).toBe('button');
    expect(
      authorStepLine(
        create(TableStepActSchema, {
          kind: TableStepKind.FINED,
          seatMemberId: BO,
          payee: 'pot',
        }),
        name
      ).detail
    ).toBe('paid to the pot');
  });
});

// (kept so the unused-import check does not drop the fixture the panel tests share)
void TableHandResultSchema;
