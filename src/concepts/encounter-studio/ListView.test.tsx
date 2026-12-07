/**
 * THE WHOLE LIST A PICK WAS DRAWN FROM (rpg-project#1583, slice S8): the
 * Timeline's landing panel draws every row of the list the sender's moment
 * asked, the row picked marked, each row's `held` and `loaded` as the record
 * serves them. Nothing is worked out in the web: a served `held` that
 * disagrees with the numbers is shown as served.
 */
import type {
  RecordFeedSnapshot,
  RecordRow,
} from '@/components/session/recordFeed';
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import { ReadBackSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoomDraft } from '../world-building/roomDraft';
import { pickedListOf, tableBeatsOf } from './answeredRow';
import { doorMachineWords } from './fixtures/doorMachineWords';
import { doorReadBack, doorReadBackJson } from './fixtures/doorReadBack';
import { DOOR_PARTY, doorRunRows } from './fixtures/doorRun';
import { machineOf } from './machineView';
import { useRunFold, type WatchedRun } from './runWatch';
import { StudioWatchTimeline } from './StudioWatchTimeline';

afterEach(cleanup);

type F = Record<string, unknown>;
const GAMBLER_ONE = 'off-duty-gambler-1';
const GAMBLER_TWO = 'off-duty-gambler-2';
const WATCH: WatchedRun = { session: 'run-door', member: DOOR_PARTY };
const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Watch', items: [], groups: [] },
  'room'
);
const readBack = doorReadBack();
const words = doorMachineWords();
const names = new Map([
  [GAMBLER_ONE, 'First gambler'],
  [GAMBLER_TWO, 'Second gambler'],
  [DOOR_PARTY, 'Toolkit Sandbox Fighter'],
]);
const feedOf = (rows: RecordRow[]): RecordFeedSnapshot => ({
  rows,
  notice: undefined,
});

function TimelineOf({ rows }: { rows: RecordRow[] }): React.JSX.Element {
  const run = useRunFold(WATCH, draft, feedOf(rows));
  return (
    <StudioWatchTimeline
      watch={WATCH}
      run={run}
      draft={draft}
      names={names}
      readBack={readBack}
      machineWords={words}
    />
  );
}

/** A copy of the run whose drunk "turns the worst die" pick is changed. */
function withServed(change: (f: F) => void): RecordRow[] {
  const rows = structuredClone(doorRunRows());
  for (const r of rows) {
    const f = r.fields as F;
    if (r.beat === 'answered' && f.words === 'turns the worst die') change(f);
  }
  return rows;
}

const drunkCell = () =>
  [...document.querySelectorAll('[data-testid=timeline-cell]')].find(
    (c) =>
      (c as HTMLElement).dataset.member === GAMBLER_ONE &&
      c.textContent!.trim() === '7 picks'
  ) as HTMLElement;
const pickLanding = (text: string) =>
  screen
    .getAllByTestId('timeline-landing')
    .find((li) => li.textContent!.includes(text)) as HTMLElement;
const rowsOf = (scope: HTMLElement) =>
  [...scope.querySelectorAll('[data-testid=list-row]')] as HTMLElement[];
/** The rows that hold no further rows (the bundle's own). */
const leavesOf = (scope: HTMLElement) =>
  rowsOf(scope).filter((r) => !r.querySelector('[data-testid=list-row]'));

describe('the whole list, built from the beats', () => {
  const rows = doorRunRows();
  const tables = tableBeatsOf(rows);
  const answered = rows
    .filter((r) => r.beat === 'answered')
    .map((r) => r.fields as F);
  const turns = answered.find((f) => f.words === 'turns the worst die')!;

  it('a bundle entry holds every row of the bundle, the pick marked in it and nowhere else', () => {
    const list = pickedListOf(turns, tables, words);
    expect(list.name).toBe('drunk-hand');
    expect(list.moment).toBe('sees the roll');
    expect(list.sender).toBe('table');
    // Positive first: the list holds an entry with rows.
    expect(list.rows).toHaveLength(1);
    const entry = list.rows[0]!;
    expect(entry.bundle).toBe('wild-gambler');
    expect(entry.rows).toHaveLength(4);
    expect(entry.holdsPick).toBe(true);
    expect(entry.picked).toBe(false);
    expect(entry.rows!.map((r) => r.picked)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(entry.rows![1]!.needs).toEqual([
      'showing.3 at most 0',
      'turns_left at least 1',
    ]);
    expect(entry.rows![1]!.text).toBe(
      'when: showing.3 at most 0 and turns_left at least 1 · turns the worst die'
    );
    // The words of a row he did not pick are not served: they are not invented.
    expect(entry.rows![0]!.text).toBe('when: showing.3 at least 2');
  });

  it('a list of one row still draws, flat, with its row picked and the engine’s sentence', () => {
    const deal = answered.find((f) => f.list === 'deal-hand')!;
    const sentences = new Map(
      machineOf(readBack, 'gambler-two')!
        .tableRows.filter((r) => r.key === 'deal-hand')
        .map((r) => [r.index!, r.sentence] as const)
    );
    expect(sentences.size).toBe(1);
    const list = pickedListOf(deal, tables, words, sentences);
    expect(list.rowsOnRecord).toBe(true);
    expect(list.rows).toHaveLength(1);
    expect(list.rows[0]!.picked).toBe(true);
    expect(list.rows[0]!.text).toBe(sentences.get(0));
    expect(list.rows[0]!.held).toBe(true);
  });

  it('without the list’s table beat it says so, and draws only what the answered beat serves', () => {
    // Positive first: with the table beat the rows are on record.
    expect(pickedListOf(turns, tables, words).rowsOnRecord).toBe(true);
    const list = pickedListOf(turns, new Map(), words);
    expect(list.rowsOnRecord).toBe(false);
    // The entries the beat judged, the pick marked from its path, the served held.
    const inner = list.rows[0]!.rows!;
    expect(inner.map((r) => r.picked)).toEqual([false, true, false, false]);
    expect(inner.map((r) => r.held)).toEqual([false, true, false, false]);
    expect(inner[1]!.text).toBe('turns the worst die');
    // Nothing is made up: no bundle name, no conditions.
    expect(list.rows[0]!.bundle).toBeUndefined();
    expect(inner.every((r) => r.needs.length === 0)).toBe(true);
  });
});

describe('a row’s sentence is joined by the index its path serves, never by counting', () => {
  // Two plain rows of deal-hand, the read-back stating row 1 before row 0.
  const json = JSON.parse(JSON.stringify(doorReadBackJson));
  const group = json.sections
    .flatMap((sec: { groups: unknown[] }) => sec.groups)
    .find(
      (g: { about?: { id?: string } }) => g.about?.id === 'gambler-two'
    ) as { statements: { kind: string; path: string; sentence: string }[] };
  const at = group.statements.findIndex(
    (st) => st.kind === 'routine.row' && st.path.endsWith('deal-hand[0]')
  );
  const zero = group.statements[at]!;
  const one = {
    ...JSON.parse(JSON.stringify(zero)),
    path: zero.path.replace('[0]', '[1]'),
    sentence: 'SECOND ROW',
  };
  const reversed = [one, { ...zero, sentence: 'FIRST ROW' }];
  const dealRows = (statements: unknown[]) => {
    const copy = JSON.parse(JSON.stringify(json));
    const g = copy.sections
      .flatMap((sec: { groups: unknown[] }) => sec.groups)
      .find((x: { about?: { id?: string } }) => x.about?.id === 'gambler-two');
    g.statements.splice(at, 1, ...statements);
    return machineOf(
      fromJson(ReadBackSchema, copy as JsonValue),
      'gambler-two'
    )!.tableRows.filter((r) => r.key === 'deal-hand');
  };

  it('each row is keyed by its path’s [N] whatever order the statements come in', () => {
    const rows = dealRows(reversed);
    // Positive first: both rows are there.
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => [r.index, r.sentence])).toEqual([
      [1, 'SECOND ROW'],
      [0, 'FIRST ROW'],
    ]);
  });

  it('the list draws each entry with the sentence of its own index (fails if the join counts)', () => {
    const deal = answered0();
    const sentences = new Map(
      dealRows(reversed).map((r) => [r.index!, r.sentence] as const)
    );
    const list = pickedListOf(deal, twoRowTable(), words, sentences);
    expect(list.rows.map((r) => r.text)).toEqual(['FIRST ROW', 'SECOND ROW']);
  });

  it('a row whose path serves no index has no sentence rather than a guessed one', () => {
    const rows = dealRows([
      { ...zero, path: 'behaviorDefinitions.gambler-two.table.deal-hand' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.index).toBeNull();
    const sentences = new Map(
      rows
        .filter((r) => r.index !== null)
        .map((r) => [r.index!, r.sentence] as const)
    );
    expect(sentences.size).toBe(0);
    const list = pickedListOf(answered0(), twoRowTable(), words, sentences);
    expect(list.rows[0]!.text).toBe('no conditions');
  });
});

function answered0(): F {
  const f = doorRunRows()
    .map((r) => r.fields as F)
    .find((x) => x.list === 'deal-hand')!;
  return {
    ...f,
    path: [1],
    rows: [
      { entry: 0, held: false, loaded: 0 },
      { entry: 1, held: true, loaded: 100 },
    ],
  };
}
function twoRowTable(): Map<string, F> {
  const f = answered0();
  return new Map([
    [
      `${f.creature}|${f.key}`,
      {
        rows: [
          { entry: 0, when: [] },
          { entry: 1, when: [] },
        ],
      },
    ],
  ]);
}

describe('the Timeline panel draws the list a pick was drawn from', () => {
  it('under the picked row’s sentence: the list name, who asked, every row, the pick marked in words', () => {
    render(<TimelineOf rows={doorRunRows()} />);
    // Positive first: nothing is listed before a cell is selected.
    expect(screen.queryByTestId('timeline-list')).toBeNull();
    fireEvent.click(drunkCell());
    const line = pickLanding('turns the worst die');
    // The one-line summary stays as the heading of its landing.
    expect(
      line.querySelector('.es-timeline-landing-says')!.textContent
    ).toContain('picked row 2 of wild-gambler: turns the worst die');
    const list = within(line).getByTestId('timeline-list');
    expect(list.textContent).toContain('drunk-hand');
    expect(list.textContent).toContain('asked at “sees the roll” by the table');
    const all = rowsOf(list);
    // entry 1 + its four rows
    expect(all).toHaveLength(5);
    const picked = all.filter((r) => r.dataset.picked === 'true');
    expect(picked).toHaveLength(1);
    expect(picked[0]!.textContent).toContain('picked');
    expect(picked[0]!.textContent).toContain('turns the worst die');
    // The rows he did not pick are drawn, and not marked.
    const others = leavesOf(list).filter((r) => r.dataset.picked !== 'true');
    expect(others.length).toBeGreaterThanOrEqual(3);
    for (const r of others)
      expect(within(r).queryByTestId('list-row-picked')).toBeNull();
  });

  it('held and loaded are the served ones, even where they disagree with the numbers', () => {
    // The numbers read: showing.3 = 0, so row 1 (needs showing.3 at least 2) could not hold:
    // the record is made to serve it held, and row 2 not held.
    const rows = withServed((f) => {
      const entry = (f.rows as F[])[0]!;
      const inner = entry.rows as F[];
      inner[0]!.held = true;
      inner[0]!.loaded = 77;
      inner[1]!.held = false;
      inner[1]!.loaded = 0;
    });
    render(<TimelineOf rows={rows} />);
    fireEvent.click(drunkCell());
    const list = within(pickLanding('turns the worst die')).getByTestId(
      'timeline-list'
    );
    const inner = leavesOf(list);
    const stateOf = (r: HTMLElement) =>
      within(r).getAllByTestId('list-row-state')[0]!.textContent;
    const row1 = inner.find((r) =>
      r.textContent!.includes('when: showing.3 at least 2')
    )!;
    const row2 = inner.find((r) => r.dataset.picked === 'true')!;
    expect(stateOf(row1)).toBe('held, loaded 77');
    expect(stateOf(row2)).toBe('not held');
    // The same served value; no row shows a share the record did not serve.
    expect(row2.textContent).not.toContain('loaded');
  });

  it('with the list’s table beat gone the panel says the rows are not on this record and gives no count', () => {
    // Positive first: with the table beat the count is shown.
    const { unmount } = render(<TimelineOf rows={doorRunRows()} />);
    fireEvent.click(drunkCell());
    expect(
      within(pickLanding('turns the worst die')).getByTestId('timeline-list')
        .textContent
    ).toContain(': 1 row');
    unmount();
    render(
      <TimelineOf rows={doorRunRows().filter((r) => r.beat !== 'table')} />
    );
    fireEvent.click(drunkCell());
    const list = within(pickLanding('turns the worst die')).getByTestId(
      'timeline-list'
    );
    expect(list.textContent).toContain('not on this record');
    expect(list.textContent).not.toMatch(/\d+ rows?\b/);
    // The rows the pick itself served are drawn, the pick marked.
    expect(within(list).getAllByTestId('list-row-picked')).toHaveLength(1);
    expect(leavesOf(list).map((r) => r.dataset.held)).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
  });

  it('a held that is not served is not shown at all', () => {
    const rows = withServed((f) => {
      const inner = (f.rows as F[])[0]!.rows as F[];
      for (const r of inner) delete r.held;
    });
    render(<TimelineOf rows={rows} />);
    fireEvent.click(drunkCell());
    const list = within(pickLanding('turns the worst die')).getByTestId(
      'timeline-list'
    );
    // Positive first: the rows are there.
    expect(rowsOf(list).length).toBe(5);
    expect(within(list).queryAllByTestId('list-row-state')).toHaveLength(1);
  });

  it('the whole sentence of a bundle entry is behind a fold, reachable', () => {
    render(<TimelineOf rows={doorRunRows()} />);
    fireEvent.click(drunkCell());
    const list = within(pickLanding('turns the worst die')).getByTestId(
      'timeline-list'
    );
    const fold = list.querySelector('details')!;
    expect(fold.textContent).toContain("the bundle `wild-gambler`'s rows");
  });

  it('the panel is bounded and scrolls inside itself, and keeps the selected cell in view', () => {
    const cellScroll: unknown[] = [];
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      cellScroll.push(this.dataset.testid ?? this.className);
    };
    try {
      render(<TimelineOf rows={doorRunRows()} />);
      fireEvent.click(drunkCell());
      // The cell is brought into view last, so it wins over the panel.
      expect(cellScroll.at(-1)).toBe('timeline-cell');
      expect(screen.getByTestId('timeline-landings').tabIndex).toBe(0);
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });
});
