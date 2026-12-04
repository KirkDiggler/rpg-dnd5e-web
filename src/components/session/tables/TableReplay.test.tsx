import {
  ALICE,
  BOB,
  GUARD,
  NAMES,
  STEPS,
  TABLE,
  tableRow,
  tableRunRows,
} from '@/concepts/encounter-studio/tableRun.test-fixtures';
import { create } from '@bufbuild/protobuf';
import {
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { GameTableSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TablePanel } from './TablePanel';
import { TableReplay } from './TableReplay';

afterEach(cleanup);

/** Rows [0, upTo) are in; the column is the table move that holds row `last`. */
function show(
  rows = tableRunRows(),
  upTo = rows.length,
  from = 0,
  through = rows.length,
  onSeekRecord = vi.fn()
) {
  render(
    <TableReplay
      rows={rows}
      from={from}
      upTo={upTo}
      through={through}
      tableId={TABLE}
      memberNames={NAMES}
      onSeekRecord={onSeekRecord}
    />
  );
  return onSeekRecord;
}

const dice = () =>
  within(screen.getByTestId('table-replay-view'))
    .queryAllByRole('img')
    .filter((el) => /^Die showing/.test(el.getAttribute('aria-label') ?? ''));

describe('TableReplay', () => {
  it('the table is drawn as the chosen step’s audience saw it', () => {
    show(tableRunRows(), 6); // through the turned step, told to Alice
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as Alice saw it'
    );
    expect(screen.getByTestId('table-step').textContent).toContain(
      'Alice turns a 6 to a 1 (die 1). Sleight of Hand 12.'
    );
  });

  it('the dice under a cup are drawn for the author: the roller’s step shows them, the others’ shows the cup down', () => {
    // The roller's own step (told to Alice alone): her five sixes.
    show(tableRunRows(), 4);
    expect(dice()).toHaveLength(5);
    expect(screen.queryByTestId(`table-cup-${ALICE}`)).toBeNull();
    cleanup();
    // The same roll as the others were told: the cup is down, no dice.
    show(tableRunRows(), 5);
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as Bob and Guard saw it'
    );
    expect(dice()).toHaveLength(0);
    expect(screen.getByTestId(`table-cup-${ALICE}`).textContent).toBe(
      'Under the cup'
    );
  });

  it('the compare is drawn with every score and who beat it, told to no one', () => {
    show(tableRunRows({ compared: 'typed' }), 7);
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as no one saw it (in the record only)'
    );
    const line = screen.getByTestId('table-step').textContent ?? '';
    expect(line).toContain('is compared with the table');
    expect(line).toContain('scores Bob 21 (watch), Guard 11 (passive)');
    expect(line).toContain('beaten by Bob');
    const steps = screen.getByTestId('table-replay-steps').textContent ?? '';
    expect(steps).toContain('in the record only, told to no one');
  });

  it('an untyped compare says so in words and shows the raw row, never blank', () => {
    show(tableRunRows({ compared: 'untyped' }), 7);
    expect(screen.getByTestId('table-replay-untyped').textContent).toContain(
      'The compare is in the record only, and this server has not typed it yet.'
    );
    expect(
      screen
        .getAllByTestId('table-raw-row')
        .map((e) => e.textContent)
        .join('')
    ).toContain('"compared"');
  });

  it('a step from an older file says to save again and shows the raw row', () => {
    show(tableRunRows({ typed: false }), 4);
    const untyped = screen.getByTestId('table-replay-untyped');
    expect(untyped.textContent).toContain(
      'This step was saved before table replay; save the run again to see the table.'
    );
    expect(screen.getAllByTestId('table-raw-row')[0]!.textContent).toContain(
      '"rolled"'
    );
    // The list names it too, and an absent audience says so.
    const steps = screen.getByTestId('table-replay-steps').textContent ?? '';
    expect(steps).toContain('save the run again');
    expect(steps).toContain('who this was told to is not in this file');
  });

  it('an unknown kind draws the table and names the kind', () => {
    const unknown = create(TableStepActSchema, {
      tableId: TABLE,
      kind: 99 as TableStepKind,
      seatMemberId: ALICE,
      table: STEPS.rolled.table,
    });
    const rows = [
      ...tableRunRows().slice(0, 3),
      tableRow(
        '0010',
        'table_move:9',
        ALICE,
        'mystery',
        [ALICE, BOB, GUARD],
        unknown
      ),
    ];
    show(rows, rows.length);
    expect(screen.getByTestId('table-step').textContent).toBe(
      'A table step the studio cannot name yet: 99'
    );
    expect(screen.getByTestId('table-replay-view')).toBeTruthy(); // still drawn
  });

  it('the table is drawn in the flow of the page, never as the play screen’s floating panel', () => {
    show(tableRunRows(), 6);
    const view = screen.getByTestId('table-replay-view');
    expect(view.className).not.toContain('equip-popover'); // that class floats above its parent
    expect(view.className).toContain('inline');
    expect(view.textContent).toContain('The mess hall table');
  });

  it('nobody is "You" in the author’s view, the seat the eyes belong to is named', () => {
    show(tableRunRows(), 4); // the roller's own step: the eyes are Alice's
    expect(screen.getByTestId(`table-seat-${ALICE}`).textContent).toContain(
      'Alice'
    );
    expect(screen.getByTestId('table-replay-view').textContent).not.toMatch(
      /\bYou\b|Your turn/
    );
  });

  it('the play panel keeps its floating drawing', () => {
    render(
      <TablePanel
        table={STEPS.rolled.table!}
        viewerMember={ALICE}
        memberNames={NAMES}
        playing={null}
        busy={false}
        onMove={vi.fn()}
      />
    );
    expect(screen.getByTestId('table-panel').className).toContain(
      'equip-popover'
    );
  });

  it('the column lists its steps with who each was told to, and a click seeks to just after it', () => {
    const rows = tableRunRows({ compared: 'typed' });
    const seek = show(rows, 8, 5, 8);
    const list = screen.getByTestId('table-replay-steps');
    const items = within(list).getAllByRole('button');
    expect(items.map((b) => b.textContent)).toEqual([
      'Alice turns a 6 to a 1 (die 1). Sleight of Hand 12. · 1d20+1 · dice 11 — told to Alice',
      "Alice's turn (cheat 12) is compared with the table · scores Bob 21 (watch), Guard 11 (passive) · beaten by Bob — in the record only, told to no one",
      'Bob saw Alice turn a die. — told to Bob, and whoever shares with Bob',
    ]);
    expect(items[2]!.getAttribute('aria-current')).toBe('step');
    fireEvent.click(items[0]!);
    expect(seek).toHaveBeenCalledWith('0006');
  });

  it('a longer audience reads as a list, not a chain of "and"', () => {
    const rows = tableRunRows();
    rows[3] = tableRow(
      '0004',
      'table_move:2',
      ALICE,
      'rolled',
      [ALICE, BOB, GUARD, 'away'],
      STEPS.rolled
    );
    show(rows, 4);
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as Alice, Bob, Guard and away saw it'
    );
  });

  it('says so when no step of the table is in the record yet', () => {
    show(tableRunRows(), 2); // before the first table step
    expect(screen.getByTestId('table-replay-none')).toBeTruthy();
  });

  it('an untyped compare reads the same true thing in the pane and the step list; an old file says to save again', () => {
    show(tableRunRows({ compared: 'untyped' }), 7, 5, 8);
    const pane = screen.getByTestId('table-replay-untyped').textContent ?? '';
    const list = screen.getByTestId('table-replay-steps').textContent ?? '';
    const said =
      'The compare is in the record only, and this server has not typed it yet.';
    expect(pane).toContain(said);
    expect(list).toContain(said);
    expect(pane + list).not.toContain('save the run again');
    cleanup();
    show(tableRunRows({ typed: false }), 7, 5, 8);
    expect(screen.getByTestId('table-replay-untyped').textContent).toContain(
      'save the run again'
    );
    expect(screen.getByTestId('table-replay-steps').textContent).toContain(
      'save the run again'
    );
    expect(screen.getByTestId('table-replay-steps').textContent).not.toContain(
      'has not typed it yet'
    );
  });

  it('nobody is "You" or "Your" and nothing can be pressed in the author’s drawing, for any step', () => {
    // Positive first: the play panel says "Your roll" and its dice toggle
    // (a roll shown, not under the cup).
    cleanup();
    render(
      <TablePanel
        table={STEPS.shown.table!}
        viewerMember={ALICE}
        memberNames={NAMES}
        playing={null}
        busy={false}
        onMove={vi.fn()}
      />
    );
    expect(screen.getByTestId('table-dice').textContent).toContain('Your roll');
    expect(
      screen.queryAllByRole('button', { name: /^Die showing/ }).length
    ).toBeGreaterThan(0);
    cleanup();
    for (let upTo = 3; upTo <= 9; upTo++) {
      show(tableRunRows({ compared: 'typed' }), upTo);
      const view = screen.getByTestId('table-replay-view');
      expect(view.textContent).not.toMatch(/\bYou\b|\bYour\b/);
      expect(within(view).queryAllByRole('button')).toHaveLength(0);
      cleanup();
    }
  });

  it('the roller’s own step names her roll in the third person', () => {
    show(tableRunRows(), 4);
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as Alice saw it'
    );
    expect(screen.getByTestId('table-dice').textContent).toContain(
      "Alice's roll is under the cup. The table has not seen it yet."
    );
    expect(dice()).toHaveLength(5);
  });

  it('an audience equal to the step’s seats is labelled as everyone, never by names', () => {
    show(tableRunRows(), 9); // the show, told to every seat
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as everyone at the table saw it'
    );
  });

  it('a repeated audience member reads once', () => {
    const rows = tableRunRows();
    rows[3] = tableRow(
      '0004',
      'table_move:2',
      ALICE,
      'rolled',
      [ALICE, ALICE, BOB],
      STEPS.rolled
    );
    show(rows, 4);
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as Alice and Bob saw it'
    );
  });

  it('a roll shown to one seat is no toggle and no hint in the author’s drawing', () => {
    // Told to Alice alone, with her dice showing and not under the cup: in play
    // these are toggles under "Pick the dice you keep".
    const rows = [
      ...tableRunRows().slice(0, 3),
      tableRow('0010', 'table_move:5', ALICE, 'rolled', [ALICE], STEPS.shown),
    ];
    show(rows, rows.length);
    const view = screen.getByTestId('table-replay-view');
    expect(within(view).queryAllByRole('img').length).toBeGreaterThan(0); // dice are drawn
    expect(within(view).queryAllByRole('button')).toHaveLength(0);
    expect(view.textContent).not.toContain('Pick the dice you keep');
    expect(screen.getByTestId('table-dice').textContent).toContain(
      "Alice's roll"
    );
  });

  describe('two members with one display name', () => {
    const G1 = 'off-duty-gambler-1';
    const G2 = 'off-duty-gambler-2';
    const twinNames = new Map([
      [ALICE, 'Alice'],
      [G1, 'Off-duty gambler'],
      [G2, 'Off-duty gambler'],
    ]);
    const twinTable = create(GameTableSchema, {
      id: TABLE,
      name: 'The mess hall table',
      game: STEPS.cupped.table!.game,
      stakeCopper: 20,
      seats: [
        { memberId: ALICE, guard: false, purseCopper: 0, sittingOut: false },
        { memberId: G1, guard: true, purseCopper: 300, sittingOut: false },
        { memberId: G2, guard: true, purseCopper: 300, sittingOut: false },
      ],
      hand: {
        potCopper: 60,
        activeMemberId: ALICE,
        seats: [
          {
            memberId: ALICE,
            kept: [],
            rolled: [],
            underCup: true,
            done: false,
            total: 0,
          },
          {
            memberId: G1,
            kept: [1],
            rolled: [],
            underCup: false,
            done: false,
            total: 1,
          },
          {
            memberId: G2,
            kept: [2],
            rolled: [],
            underCup: false,
            done: false,
            total: 2,
          },
        ],
      },
    });
    const twinRows = () => {
      const cupped = create(TableStepActSchema, {
        tableId: TABLE,
        kind: TableStepKind.CUPPED,
        seatMemberId: ALICE,
        table: twinTable,
      });
      const compared = create(TableStepActSchema, {
        tableId: TABLE,
        kind: TableStepKind.COMPARED,
        seatMemberId: ALICE,
        total: 12,
        scores: [
          { memberId: G1, score: 12, source: 'passive' },
          { memberId: G2, score: 13, source: 'passive' },
        ],
        beatenMemberIds: [G1, G2],
        table: twinTable,
      });
      return [
        tableRow('0003', 'table_move:1', ALICE, 'cupped', [G1, G2], cupped),
        tableRow('0004', 'table_move:1', ALICE, 'compared', [], compared),
      ];
    };
    const showTwins = (upTo: number) => {
      const rows = twinRows();
      render(
        <TableReplay
          rows={rows}
          from={0}
          upTo={upTo}
          through={rows.length}
          tableId={TABLE}
          memberNames={twinNames}
          onSeekRecord={vi.fn()}
        />
      );
    };

    it('twins are told apart by id in the told-to line, the beaten-by list, the seat rows and the label', () => {
      showTwins(1);
      const label = screen.getByTestId('table-replay-as').textContent ?? '';
      expect(label).toBe(
        'The table as Off-duty gambler (off-duty-gambler-1) and Off-duty gambler (off-duty-gambler-2) saw it'
      );
      const lines = screen.getByTestId('table-replay-steps').textContent ?? '';
      expect(lines).toContain(
        'told to Off-duty gambler (off-duty-gambler-1) and Off-duty gambler (off-duty-gambler-2)'
      );
      expect(lines).toContain(
        'beaten by Off-duty gambler (off-duty-gambler-1), Off-duty gambler (off-duty-gambler-2)'
      );
      expect(screen.getByTestId(`table-seat-${G1}`).textContent).toContain(
        'Off-duty gambler (off-duty-gambler-1)'
      );
      expect(screen.getByTestId(`table-seat-${G2}`).textContent).toContain(
        'Off-duty gambler (off-duty-gambler-2)'
      );
      // A name that is unique in the context stays plain.
      expect(screen.getByTestId(`table-seat-${ALICE}`).textContent).toContain(
        'Alice'
      );
      expect(
        screen.getByTestId(`table-seat-${ALICE}`).textContent
      ).not.toContain('Alice (');
    });

    it('unique names stay plain in the same drawing', () => {
      show(tableRunRows(), 6);
      expect(screen.getByTestId('table-replay-view').textContent).not.toMatch(
        /\(guard-1\)|\(alice\)|\(bob\)/
      );
    });

    it('the play panel keeps plain names', () => {
      render(
        <TablePanel
          table={twinTable}
          viewerMember={ALICE}
          memberNames={twinNames}
          playing={null}
          busy={false}
          onMove={vi.fn()}
        />
      );
      const seat = screen.getByTestId(`table-seat-${G1}`).textContent ?? '';
      expect(seat).toContain('Off-duty gambler');
      expect(seat).not.toContain('(off-duty-gambler-1)');
    });
  });
});
