/**
 * WATCH A RUN S4's strip (rpg-project#1011): a cell click shows that step
 * and selects that creature; the current step is marked; the changed-only
 * toggle hides quiet creatures. Beats are hand-built in the wire shape.
 */
import type {
  RecordFeedSnapshot,
  RecordRow,
} from '@/components/session/recordFeed';
import { create } from '@bufbuild/protobuf';
import {
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoomDraft } from '../world-building/roomDraft';
import { useRunFold, type WatchedRun } from './runWatch';
import { StudioWatchTimeline } from './StudioWatchTimeline';
import {
  ALICE,
  GUARD,
  SEATS,
  STEPS,
  NAMES as TABLE_NAMES,
  tableRow,
  tableRunRows,
} from './tableRun.test-fixtures';

afterEach(cleanup);

const WATCH: WatchedRun = { session: 'run-1', member: 'hero' };
const row = (
  id: string,
  act: string,
  beat: string,
  fields: Record<string, unknown>
): RecordRow => ({ id, at: 1n, act, beat, fields: { beat, ...fields } });

const rows: RecordRow[] = [
  row('1', 'move:1', 'moved', { member: 'hero', position: { x: 1, y: 0 } }),
  row('2', 'time:1', 'answered', {
    creature: 'west',
    word: 'toward',
    selector: 'path',
    key: 'time',
  }),
  row('3', 'move:2', 'moved', { member: 'hero', position: { x: 2, y: 0 } }),
  row('4', 'move:2', 'state', {
    member: 'gate-1',
    from: 'posted',
    to: 'alert',
    reason: 'heard a step',
  }),
  row('5', 'move:3', 'moved', { member: 'hero', position: { x: 3, y: 0 } }),
  row('6', 'move:3', 'moved', { member: 'quiet', position: { x: 9, y: 0 } }),
  row('7', 'move:4', 'moved', { member: 'hero', position: { x: 4, y: 0 } }),
];
const feed: RecordFeedSnapshot = { rows, notice: undefined };
const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Watch', items: [], groups: [] },
  'room'
);

let seen: { step: number | null; selected: string | null } = {
  step: null,
  selected: null,
};

function Harness(): React.JSX.Element {
  const run = useRunFold(WATCH, draft, feed);
  seen = { step: run.step, selected: run.selected };
  return <StudioWatchTimeline watch={WATCH} run={run} draft={draft} />;
}

const cell = (member: string, step: number): HTMLElement =>
  screen
    .getAllByTestId('timeline-cell')
    .find(
      (c) => c.dataset.member === member && c.dataset.step === String(step)
    )!;

describe('StudioWatchTimeline', () => {
  it('a cell click shows that step and selects that creature', () => {
    render(<Harness />);
    fireEvent.click(cell('gate-1', 2));
    expect(seen).toEqual({ step: 2, selected: 'gate-1' });
    expect(screen.getByTestId('timeline-now').dataset.step).toBe('2');
    expect(cell('gate-1', 2).getAttribute('aria-current')).toBe('step');
    expect(cell('gate-1', 2).getAttribute('aria-label')).toContain(
      'state alert (changed)'
    );
  });

  it('the last cell is Live; arrows walk the row', () => {
    render(<Harness />);
    fireEvent.click(cell('west', 1));
    fireEvent.keyDown(cell('west', 1), { key: 'ArrowRight' });
    expect(seen.step).toBe(2);
    const last = Number(
      screen.getAllByTestId('timeline-cell').at(-1)!.dataset.step
    );
    fireEvent.click(cell('west', last));
    expect(seen.step).toBeNull();
    expect(screen.getByTestId('timeline-now').dataset.step).toBe(String(last));
  });

  it('draws the state band and the did mark', () => {
    render(<Harness />);
    expect(
      screen.getAllByTestId('timeline-band').map((b) => b.dataset.state)
    ).toContain('alert');
    expect(cell('west', 1).textContent).toBe('toward path');
  });

  it('only creatures that changed hides the quiet ones, keeps the party', () => {
    render(<Harness />);
    const members = () =>
      screen.getAllByTestId('timeline-row').map((r) => r.dataset.member);
    expect(members()).toContain('quiet');
    fireEvent.click(screen.getByTestId('timeline-only-changed'));
    expect(members()).not.toContain('quiet');
    expect(members()).toContain('hero');
    expect(members()).toContain('gate-1');
  });
});

describe('StudioWatchTimeline: why you stopped (rpg-project#1011)', () => {
  const held: RecordRow[] = [
    ...rows,
    row('8', 'move:5', 'barred', {
      mover: 'hero',
      barrier: 'gate-1',
      cell: { x: 5, y: 0 },
    }),
    row('9', 'move:5', 'addressed', {
      interaction: 'gate',
      member: 'hero',
      guard: 'gate-1',
    }),
  ];
  function Held({ shown }: { shown: RecordRow[] }): React.JSX.Element {
    const run = useRunFold(WATCH, draft, { rows: shown, notice: undefined });
    return (
      <StudioWatchTimeline
        watch={WATCH}
        run={run}
        draft={draft}
        names={new Map([['gate-1', 'Guard']])}
        refusal="Guard holds the way."
      />
    );
  }

  it('says the stop, who held the way and who addressed whom; the next step clears it', () => {
    const { rerender } = render(<Held shown={held} />);
    const banner = screen.getByTestId('timeline-stop-banner');
    expect(banner.textContent).toContain('Stopped: Guard holds the way.');
    expect(banner.textContent).toContain('Guard (gate-1) blocks the way');
    expect(banner.textContent).toContain('Guard (gate-1) addressed hero');
    rerender(
      <Held
        shown={[
          ...held,
          row('10', 'move:6', 'moved', {
            member: 'hero',
            position: { x: 6, y: 0 },
          }),
        ]}
      />
    );
    // The Live refusal is the caller's to clear on the next step; the
    // record's lines belong to the step they were written in.
    expect(
      screen.getByTestId('timeline-stop-banner').textContent
    ).not.toContain('blocks the way');
  });
});

describe('StudioWatchTimeline, a game table (rpg-project#1529)', () => {
  const TWATCH: WatchedRun = { session: 'run-1', member: 'alice' };
  const tfeed: RecordFeedSnapshot = { rows: tableRunRows(), notice: undefined };
  let tseen: { step: number | null; selected: string | null } = {
    step: null,
    selected: null,
  };
  function THarness(): React.JSX.Element {
    const run = useRunFold(TWATCH, draft, tfeed);
    tseen = { step: run.step, selected: run.selected };
    return (
      <StudioWatchTimeline
        watch={TWATCH}
        run={run}
        draft={draft}
        names={TABLE_NAMES}
      />
    );
  }

  it('a table gets a row below the creatures, labelled with its name', () => {
    render(<THarness />);
    const rows = screen.getAllByTestId('timeline-row');
    // Positive first: the party's rows are drawn.
    expect(rows.some((r) => r.dataset.member === 'alice')).toBe(true);
    const table = rows.find(
      (r) => r.dataset.member === 'table:mess-hall-table'
    )!;
    expect(table.textContent).toContain('Table: The mess hall table');
    expect(rows[rows.length - 1]).toBe(table);
  });

  it('a table cell carries its steps in words and a click selects the table', () => {
    const open = vi.fn();
    function Open(): React.JSX.Element {
      const run = useRunFold(TWATCH, draft, tfeed);
      tseen = { step: run.step, selected: run.selected };
      return (
        <StudioWatchTimeline
          watch={TWATCH}
          run={run}
          draft={draft}
          names={TABLE_NAMES}
          onOpenMachine={open}
        />
      );
    }
    render(<Open />);
    const cells = screen
      .getAllByTestId('timeline-cell')
      .filter((c) => c.dataset.member === 'table:mess-hall-table');
    const turn = cells.find((c) =>
      c.getAttribute('aria-label')?.includes('Alice turns a 6 to a 1')
    )!;
    expect(turn.getAttribute('aria-label')).toContain('table:');
    expect(turn.getAttribute('aria-label')).not.toContain('no state recorded');
    expect(turn.textContent).toContain('turns a die');
    fireEvent.click(turn);
    expect(tseen.selected).toBe('table:mess-hall-table');
    expect(tseen.step).toBe(Number(turn.dataset.step));
    // The table is drawn where the machine is drawn: the panel is opened.
    expect(open).toHaveBeenCalled();
  });

  describe('what a table cell says at cell width', () => {
    it('the legend explains the table row', () => {
      render(<THarness />);
      const legend = screen.getByTestId('watch-timeline').textContent ?? '';
      expect(legend).toContain('table row: who did what in that step');
      expect(legend).toContain('“+N” more table steps behind it');
      expect(legend).toContain('“private”');
      expect(legend).toContain('a mixed column is marked as a whole');
    });

    it('the player’s step is the headline even when a guard’s step comes first in the column', () => {
      const guardRolled = create(TableStepActSchema, {
        tableId: 'mess-hall-table',
        kind: TableStepKind.ROLLED,
        seatMemberId: GUARD,
        faces: [1, 2],
        table: STEPS.cupped.table,
      });
      const rows = [
        ...tableRunRows(),
        // The act opens on a row that names the player; a guard steps first.
        {
          id: '0010',
          at: 1n,
          act: 'table_move:6',
          beat: 'moved',
          fields: { beat: 'moved', member: ALICE, position: { x: 0, y: 0 } },
        },
        tableRow('0011', 'table_move:6', GUARD, 'rolled', SEATS, guardRolled),
        tableRow('0012', 'table_move:6', ALICE, 'shown', SEATS, STEPS.shown),
      ];
      const feedFor: RecordFeedSnapshot = { rows, notice: undefined };
      function C(): React.JSX.Element {
        const run = useRunFold(TWATCH, draft, feedFor);
        return (
          <StudioWatchTimeline
            watch={TWATCH}
            run={run}
            draft={draft}
            names={TABLE_NAMES}
          />
        );
      }
      render(<C />);
      const last = screen
        .getAllByTestId('timeline-cell')
        .filter((c) => c.dataset.member === 'table:mess-hall-table')
        .at(-1)!;
      const lines = [...last.querySelectorAll('span')].map(
        (x) => x.textContent
      );
      expect(lines[0]).toBe('Alice'); // not the guard's step that came first
      expect(lines.join(' ')).toContain('+1');
    });

    const cellsOfTable = () =>
      screen
        .getAllByTestId('timeline-cell')
        .filter((c) => c.dataset.member === 'table:mess-hall-table');
    const spans = (cell: HTMLElement) =>
      [...cell.querySelectorAll('span')].map((s) => s.textContent);

    it('a table cell has visible text naming the actor and the act', () => {
      render(<THarness />);
      const cells = cellsOfTable();
      // Positive first: the step where the table did not change is empty.
      expect(cells[0]!.textContent).toBe('');
      const roll = cells.find((c) => spans(c).includes('rolls'))!;
      expect(spans(roll)[0]).toBe('Alice');
      const watch = cells.find((c) => spans(c).includes('watches'))!;
      expect(spans(watch)[0]).toBe('Bob');
      const show = cells.find((c) => spans(c).includes('shows'))!;
      expect(spans(show)[0]).toBe('Alice');
    });

    it('the full name and every sentence are on hover', () => {
      render(<THarness />);
      const turn = cellsOfTable().find((c) =>
        spans(c).includes('turns a die')
      )!;
      const title = turn.getAttribute('title') ?? '';
      expect(title).toContain('Alice turns a die, and 2 more, private');
      expect(title).toContain('Alice turns a 6 to a 1 (die 1)');
    });

    it('a private step’s cell is marked, a public one is not', () => {
      render(<THarness />);
      const cells = cellsOfTable();
      const turn = cells.find((c) => spans(c).includes('turns a die'))!;
      expect(turn.textContent).toContain('private');
      expect(turn.className).toContain('es-timeline-cell-private');
      const show = cells.find((c) => spans(c).includes('shows'))!;
      expect(show.textContent).not.toContain('private');
      expect(show.className).not.toContain('es-timeline-cell-private');
    });

    it('a column with a player’s move and guard steps headlines the player’s move and shows +N', () => {
      const rows = tableRunRows();
      const guard = (id: string, kind: string, typed = STEPS.cupped) =>
        tableRow(id, 'table_move:5', GUARD, kind, SEATS, typed);
      const more = [
        // The player's own move opens the column; the guards' steps follow it.
        tableRow('0011', 'table_move:5', ALICE, 'dealt', SEATS, STEPS.shown),
        guard('0012', 'rolled'),
        guard('0013', 'kept'),
      ];
      const custom: RecordFeedSnapshot = {
        rows: [...rows, ...more],
        notice: undefined,
      };
      function C(): React.JSX.Element {
        const run = useRunFold(TWATCH, draft, custom);
        return (
          <StudioWatchTimeline
            watch={TWATCH}
            run={run}
            draft={draft}
            names={TABLE_NAMES}
          />
        );
      }
      render(<C />);
      const last = cellsOfTable().at(-1)!;
      expect(spans(last)[0]).toBe('Alice'); // the player's step, not a guard's
      expect(spans(last).join(' ')).toContain('+2');
    });
  });
});
