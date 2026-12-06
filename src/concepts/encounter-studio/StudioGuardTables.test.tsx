/* eslint-disable @typescript-eslint/no-explicit-any -- the tests edit the fixture's JSON freely */
/**
 * A GUARD'S TABLE ROWS AND EACH ASK, in the studio (rpg-project#1458): the
 * Machine tab draws the rows a game table asks a guard from, the timeline
 * and All decisions say each ask as what happened, and a refused site says
 * why there is no machine. The read-back and the record are real (the two
 * gamblers of the table games walk, played on rpg-api `dev` 8b1e0f31).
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
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoomDraft } from '../world-building/roomDraft';
import { castleMachinesReadBack } from './fixtures/engineReadBack';
import {
  guardStatesReadBack,
  guardStatesReadBackJson,
} from './fixtures/guardStatesReadBack';
import { guardStatesRunRows, STATES_PARTY } from './fixtures/guardStatesRun';
import {
  GAMBLER_ONE,
  GAMBLER_TWO,
  guardHoldRow,
  guardTableRunRows,
} from './fixtures/guardTableRun';
import {
  guardTablesReadBack,
  guardTablesReadBackJson,
} from './fixtures/guardTablesReadBack';
import { gameOfCreature, wayStatementOf } from './gameWays';
import { timelineOf } from './runTimeline';
import { machinesRunBy, useRunFold, type WatchedRun } from './runWatch';
import { offeredStatusOf } from './spokenTo';
import { StudioWatch } from './StudioWatch';
import { StudioWatchTimeline } from './StudioWatchTimeline';
import { askRowOf, tableAskWords } from './tableAsk';

afterEach(cleanup);

const WATCH: WatchedRun = {
  session: 'run-1',
  member: 'char_d391cae8-d41f-4821-affc-72c5bd85c2cc',
};
const feed: RecordFeedSnapshot = {
  rows: guardTableRunRows(),
  notice: undefined,
};
const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Watch', items: [], groups: [] },
  'room'
);

function Harness({
  selected,
  readBack = guardTablesReadBack(),
  refusals,
  unavailable,
  serverReason,
  shownFeed = feed,
}: {
  serverReason?: string | null;
  shownFeed?: RecordFeedSnapshot;
  selected: string;
  readBack?: ReturnType<typeof guardTablesReadBack> | null;
  refusals?: readonly { place: string; message: string }[];
  unavailable?: string | null;
}): React.JSX.Element {
  const run = useRunFold(WATCH, draft, shownFeed);
  if (run.selected !== selected) run.setSelected(selected);
  return (
    <StudioWatch
      watch={WATCH}
      run={run}
      readBack={readBack}
      readBackRefusals={refusals}
      readBackUnavailable={unavailable}
      readBackServerReason={serverReason}
      names={new Map([[GAMBLER_ONE, 'Off-duty gambler']])}
      onStop={vi.fn()}
      onPlayInGame={vi.fn()}
    />
  );
}

const rowsPanel = () => screen.getByTestId('machine-table-rows');
/** The rows' own list: the first list in the block (the ways list follows). */
const rowItems = () =>
  [...rowsPanel().querySelectorAll(':scope > ul:first-of-type > li')].map(
    (li) => li.textContent
  );

describe('the Machine tab draws the rows a table asks', () => {
  it('gambler-1: the three drunk rows with their weights and ways, and the sober row', () => {
    render(<Harness selected={GAMBLER_ONE} />);
    // Positive first: his machine is drawn.
    expect(screen.getByText('gambler-one')).toBeTruthy();
    const panel = within(rowsPanel());
    expect(
      panel.getByText('His play list: how he plays at a game table')
    ).toBeTruthy();
    const items = rowItems();
    expect(items).toHaveLength(4);
    expect(items[0]).toContain('holds the status `drunk`');
    expect(items[0]).toContain('plays the way “reckless”');
    expect(items[0]).toContain('(weight 3)');
    expect(items[1]).toContain('plays the way “only-threes”');
    expect(items[1]).toContain('(weight 2)');
    expect(items[2]).toContain('plays the way “best-two”');
    expect(items[3]).toContain('NOT (');
    expect(items[3]).toContain('plays the way “careful”');
  });

  it('gambler-2: the pot row, then the way it otherwise plays', () => {
    render(<Harness selected={GAMBLER_TWO} />);
    const items = rowItems();
    expect(items).toHaveLength(2);
    expect(items[0]).toContain("the asker's `pot` is at least 40");
    expect(items[0]).toContain('plays the way “watcher”');
    expect(items[1]).toContain('plays the way “best-two”');
    expect(items[1]).not.toContain('if ');
  });

  it('a machine with only time rows draws exactly as before: no heading, no list', () => {
    const castleFeed: RecordFeedSnapshot = {
      notice: undefined,
      rows: [
        {
          id: '2',
          at: 1n,
          act: 'move:1',
          beat: 'state',
          fields: {
            beat: 'state',
            member: 'gate-1',
            from: 'posted',
            to: 'alert',
          },
        },
      ],
    };
    render(
      <Harness
        selected="gate-1"
        readBack={castleMachinesReadBack()}
        shownFeed={castleFeed}
      />
    );
    // Positive first: the castle's machine is drawn for gate-1.
    expect(
      document.querySelector('[data-machine="gate-1-policy"]')
    ).not.toBeNull();
    expect(screen.queryByTestId('machine-table-rows')).toBeNull();
    expect(
      screen.queryByText('His play list: how he plays at a game table')
    ).toBeNull();
  });
});

describe('a refused site says why there is no machine', () => {
  it('shows the refusal’s own sentence, not "has not said"', () => {
    render(
      <Harness
        selected={GAMBLER_ONE}
        readBack={null}
        refusals={[
          {
            place: 'File key',
            message: 'that key is a reference; save it under your own key',
          },
        ]}
      />
    );
    expect(
      screen.getByText(
        /The site is refused, so the engine has not read the machines back\./
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        /File key: that key is a reference; save it under your own key/
      )
    ).toBeTruthy();
    expect(screen.queryByText(/has not said the machines/)).toBeNull();
  });

  it('with no refusal and no cause it still says the old words', () => {
    render(<Harness selected={GAMBLER_ONE} readBack={null} />);
    expect(
      screen.getByText('The engine has not said the machines yet.')
    ).toBeTruthy();
  });

  it('with no refusal but a cause, it says the cause', () => {
    render(
      <Harness
        selected={GAMBLER_ONE}
        readBack={null}
        unavailable="The server has not checked this draft yet."
      />
    );
    expect(
      screen.getByText('The server has not checked this draft yet.')
    ).toBeTruthy();
  });
});

describe('the timeline says each ask as what happened', () => {
  const start = {
    creatures: [
      { id: GAMBLER_ONE, cell: { q: -1, r: 0 } },
      { id: GAMBLER_TWO, cell: { q: 1, r: 0 } },
    ],
    partyStart: { q: 0, r: 0 },
    self: WATCH.member,
  };
  const names = new Map([
    [GAMBLER_ONE, 'Off-duty gambler'],
    [GAMBLER_TWO, 'Off-duty gambler'],
  ]);
  const textsOf = (id: string, readBack = guardTablesReadBack()): string[] =>
    timelineOf(start, guardTableRunRows(), names, readBack)
      .rows.find((r) => r.id === id)!
      .cells.flatMap((c) => (c.did?.text ? [c.did.text] : []));

  it('names the way, the numbers handed and which row it was; record only', () => {
    const texts = textsOf(GAMBLER_ONE);
    // Positive first: the sober ask is there.
    const sober = texts.find((t) => t.includes('→ careful'));
    expect(sober).toBeTruthy();
    expect(sober).toContain('asked how it plays → careful');
    expect(sober).toContain('pot 60, stake 20');
    expect(sober).toContain('row 4 of `gambler-one`');
    expect(sober).toContain('record only');
    const drunk = texts.join(' ');
    expect(drunk).toContain('asked how it plays → only-threes');
    expect(drunk).toContain('asked how it plays → reckless');
    expect(drunk).toContain('row 2 of `gambler-one`');
    expect(drunk).toContain('row 1 of `gambler-one`');
  });

  it('with no read-back (a refused site) it makes no claim about the tab’s numbering', () => {
    const sober = textsOf(GAMBLER_ONE, null as never).find((t) =>
      t.includes('→ careful')
    );
    expect(sober).toContain('answer 4 of its table rows');
    expect(sober).not.toContain('row 4 of');
  });

  it('tells the two same-named gamblers apart by their own ways', () => {
    const two = textsOf(GAMBLER_TWO).join(' ');
    expect(two).toContain('asked how it plays → watcher');
    expect(two).toContain('asked how it plays → best-two');
    expect(two).not.toContain('careful');
  });
});

describe('the timeline cell reads the ask in visible text', () => {
  const TIMELINE_NAMES = new Map([
    [GAMBLER_ONE, 'Off-duty gambler'],
    [GAMBLER_TWO, 'Off-duty gambler (2)'],
  ]);
  function TimelineHarness(): React.JSX.Element {
    const run = useRunFold(WATCH, draft, feed);
    return (
      <StudioWatchTimeline
        watch={WATCH}
        run={run}
        draft={draft}
        names={TIMELINE_NAMES}
        readBack={guardTablesReadBack()}
      />
    );
  }
  const cellTexts = (member: string): string[] =>
    screen
      .getAllByTestId('timeline-cell')
      .filter((c) => c.dataset.member === member)
      .map((c) => c.textContent ?? '')
      .filter(Boolean);

  it('says the way in the cell, not only "play"', () => {
    render(<TimelineHarness />);
    const texts = cellTexts(GAMBLER_ONE);
    // Positive first: the cell has text, and it names the sober way.
    expect(texts).toContain('not drunk: careful');
    expect(texts).not.toContain('play');
  });

  it('several asks with different ways in one cell: the last way and how many others', () => {
    render(<TimelineHarness />);
    // gambler-1 was asked twice in one step and answered only-threes, then reckless.
    // (his cell also says he was spoken to: the line was said in that step)
    expect(
      cellTexts(GAMBLER_ONE).some((t) => t.endsWith('drunk: reckless +1'))
    ).toBe(true);
    // gambler-2 was asked best-two, then watcher.
    expect(cellTexts(GAMBLER_TWO)).toContain('pot at least 40: watcher +1');
  });

  it('the hover still carries the full line', () => {
    render(<TimelineHarness />);
    const cell = screen
      .getAllByTestId('timeline-cell')
      .find((c) => c.textContent === 'not drunk: careful')!;
    expect(cell.getAttribute('title')).toContain(
      "asked how it plays → careful · pot 60, stake 20 · row 4 of `gambler-one` · when not status drunk · weight 1 of 1 · Lady's Favor has a way of playing named `careful`"
    );
  });
});

describe('a same-named row keeps its number visible', () => {
  function TimelineHarness({
    names,
  }: {
    names: ReadonlyMap<string, string>;
  }): React.JSX.Element {
    const run = useRunFold(WATCH, draft, feed);
    return (
      <StudioWatchTimeline
        watch={WATCH}
        run={run}
        draft={draft}
        names={names}
      />
    );
  }

  it('the (2) is its own element that never shrinks, apart from the name that is cut', () => {
    render(
      <TimelineHarness
        names={
          new Map([
            [GAMBLER_ONE, 'Off-duty gambler'],
            [GAMBLER_TWO, 'Off-duty gambler (2)'],
          ])
        }
      />
    );
    const header = screen
      .getAllByRole('rowheader')
      .find((h) => h.textContent === 'Off-duty gambler (2)')!;
    // Positive first: the whole name reads in full.
    expect(header).toBeTruthy();
    const tail = within(header).getByTestId('timeline-name-tail');
    expect(tail.textContent).toBe(' (2)');
    expect(tail.style.flexShrink).toBe('0');
    // The first guard, with no number, has none.
    const first = screen
      .getAllByRole('rowheader')
      .find((h) => h.textContent === 'Off-duty gambler')!;
    expect(within(first).queryByTestId('timeline-name-tail')).toBeNull();
  });
});

describe('the cell’s "+N", and what counts as a change', () => {
  // Steps built from the real run's own rows: each ask is a copy of a real
  // `answered` ask (new id, the step's act), each step closed by a copy of the
  // player's real table step, so the timeline sees one step per act.
  const real = guardTableRunRows();
  const askOf = (play: string): RecordRow =>
    real.find(
      (r) =>
        r.beat === 'answered' &&
        r.fields?.creature === GAMBLER_ONE &&
        r.fields?.play === play
    )!;
  const partyRow = real.find(
    (r) => r.beat === 'table_step' && r.fields?.actor === WATCH.member
  )!;
  const joined = real.filter((r) => r.beat === 'joined');
  let seq = 0;
  const stepRows = (act: string, rows: RecordRow[]): RecordRow[] =>
    [...rows, partyRow].map((r) => ({
      ...r,
      id: `Z${String(seq++).padStart(4, '0')}`,
      act: `table_move:${act}`,
    }));
  const start = {
    creatures: [{ id: GAMBLER_ONE, cell: { q: -1, r: 0 } }],
    partyStart: { q: 0, r: 0 },
    self: WATCH.member,
  };
  const cellsOf = (steps: RecordRow[][]) =>
    timelineOf(
      start,
      [...joined, ...steps.flatMap((rows, i) => stepRows(`S${i}`, rows))],
      new Map([[GAMBLER_ONE, 'Off-duty gambler']])
    )
      .rows.find((row) => row.id === GAMBLER_ONE)!
      .cells.filter((c) => c.did?.ask);

  it('counts only the OTHER table asks: a time pick beside two asks still reads +1, three asks +2', () => {
    const [single, withHold, three] = cellsOf([
      [askOf('reckless')],
      [guardHoldRow, askOf('only-threes'), askOf('reckless')],
      [askOf('careful'), askOf('only-threes'), askOf('reckless')],
    ]);
    // Positive first: one ask is no "+N".
    expect(single!.did!.ask).toMatchObject({ way: 'reckless', more: 0 });
    expect(single!.did!.mark).toBe('→ reckless');
    // The time pick is another doing, not another ask.
    expect(withHold!.did!.ask).toMatchObject({
      way: 'reckless',
      more: 1,
      others: 'say',
    });
    expect(withHold!.did!.mark).toBe('say+→ reckless +1');
    expect(three!.did!.ask).toMatchObject({ way: 'reckless', more: 2 });
    expect(three!.did!.mark).toBe('→ reckless +2');
  });

  it('judges a change by the way alone: the same way with another count is no change; a new way is', () => {
    const cells = cellsOf([
      [askOf('careful')],
      [askOf('careful'), askOf('careful')],
      [askOf('reckless')],
      [askOf('reckless'), askOf('reckless'), askOf('reckless')],
      [askOf('reckless'), askOf('careful')],
    ]);
    expect(cells.map((c) => c.did!.mark)).toEqual([
      '→ careful',
      '→ careful +1',
      '→ reckless',
      '→ reckless +2',
      '→ careful +1',
    ]);
    expect(cells.map((c) => c.didChanged)).toEqual([
      false, // the first doing is not a change
      false, // careful again, one more ask
      true, // careful, then reckless
      false, // reckless again, two more asks
      true, // the last way is careful now
    ]);
  });

  it('a long way name keeps its "+N" present and apart, so only the name is cut', () => {
    const feedWith: RecordFeedSnapshot = {
      notice: undefined,
      rows: [
        ...joined,
        ...stepRows('S0', [askOf('reckless'), askOf('only-threes')]),
      ],
    };
    function LongHarness(): React.JSX.Element {
      const run = useRunFold(WATCH, draft, feedWith);
      return (
        <StudioWatchTimeline
          watch={WATCH}
          run={run}
          draft={createRoomDraft(
            {
              version: 1,
              id: 'scene',
              name: 'Watch',
              items: [],
              groups: [],
            },
            'room'
          )}
          names={new Map([[GAMBLER_ONE, 'Off-duty gambler']])}
        />
      );
    }
    render(<LongHarness />);
    const way = screen.getByTestId('timeline-ask-way');
    const more = screen.getByTestId('timeline-ask-more');
    // Positive first: the long way is drawn whole in the DOM (the cell's CSS cuts it).
    expect(way.textContent).toBe('only-threes');
    expect(more.textContent).toBe(' +1');
    // The count is its own element, outside the way, and does not shrink.
    expect(way.contains(more)).toBe(false);
    expect(more.style.flexShrink).toBe('0');
  });
});

describe('why the guard answered as he did: the row’s conditions, its weight, a changed way', () => {
  const NAMES = new Map([[GAMBLER_ONE, 'Off-duty gambler']]);
  const startOf = {
    creatures: [{ id: GAMBLER_ONE, cell: { q: -1, r: 0 } }],
    partyStart: { q: 0, r: 0 },
    self: WATCH.member,
  };
  const askCells = (rows: RecordRow[], readBack = guardTablesReadBack()) =>
    timelineOf(startOf, rows, NAMES, readBack)
      .rows.find((row) => row.id === GAMBLER_ONE)!
      .cells.filter((c) => c.did?.ask);
  function Drawn({ rows }: { rows: RecordRow[] }): React.JSX.Element {
    const run = useRunFold(WATCH, draft, { rows, notice: undefined });
    return (
      <StudioWatchTimeline
        watch={WATCH}
        run={run}
        draft={draft}
        names={NAMES}
        readBack={guardTablesReadBack()}
      />
    );
  }
  const real = guardTableRunRows();
  const withoutTableBeats = real.filter((r) => r.beat !== 'table');

  it('the cell shows the conditions of the row taken, before the way', () => {
    render(<Drawn rows={real} />);
    // Positive first: rows with conditions show them, apart from the way.
    const whens = screen.getAllByTestId('timeline-ask-when');
    expect(whens.map((w) => w.textContent)).toEqual(
      expect.arrayContaining(['not drunk', 'drunk'])
    );
    const drunk = whens.find((w) => w.textContent === 'drunk')!;
    const cell = drunk.closest('[data-testid=timeline-cell]')!;
    expect(cell.textContent).toContain('drunk: reckless');
    expect(
      within(cell as HTMLElement).getByTestId('timeline-ask-way').textContent
    ).toBe('reckless');
  });

  it('with no conditions on record the cell reads as it did: the way alone', () => {
    // Positive first: with the table beats, the asks carry conditions.
    expect(askCells(real).every((c) => c.did!.ask!.when !== '')).toBe(true);
    const bare = askCells(withoutTableBeats);
    expect(bare.length).toBeGreaterThan(0);
    for (const c of bare) expect(c.did!.ask!.when).toBe('');
  });

  it('the hover says the conditions and the weight among the open rows: weight 3 of 6', () => {
    const texts = askCells(real).map((c) => c.did!.text);
    const drunk = texts.find((t) => t.includes('→ reckless'))!;
    expect(drunk).toContain(
      'row 1 of `gambler-one` · when status drunk · weight 3 of 6'
    );
    const sober = texts.find((t) => t.includes('→ careful'))!;
    expect(sober).toContain('when not status drunk · weight 1 of 1');
  });

  it('claims no odds without the open set, and no conditions without the table beat', () => {
    const noOpen = real.map((r) =>
      r.beat === 'answered' && r.fields?.play
        ? { ...r, fields: { ...r.fields, candidates: undefined } }
        : r
    );
    const text = askCells(noOpen)
      .map((c) => c.did!.text)
      .join(' ');
    // Positive first: the conditions are still said.
    expect(text).toContain('when status drunk');
    expect(text).not.toContain('weight');
    const bare = askCells(withoutTableBeats)
      .map((c) => c.did!.text)
      .join(' ');
    expect(bare).toContain('weight 3 of 6');
    expect(bare).not.toMatch(/when (not )?status|when pot/);
  });

  it('a changed way is marked on its own, apart from the condition: a bar, a bold way, "changed from"', () => {
    render(<Drawn rows={real} />);
    const marks = screen.getAllByTestId('timeline-ask-changed');
    // Positive first: the drunk step's cell carries the marker.
    expect(marks.length).toBeGreaterThan(0);
    const cell = marks[0]!.closest(
      '[data-testid=timeline-cell]'
    ) as HTMLElement;
    expect(marks[0]!.getAttribute('title')).toBe('changed from `careful`');
    expect(cell.getAttribute('aria-label')).toContain('changed from `careful`');
    // The condition reads exactly as the condition: no glyph beside it.
    const when = within(cell).getByTestId('timeline-ask-when');
    expect(when.textContent!.trim()).toBe('drunk');
    expect(cell.textContent).not.toMatch(/[≠!]/);
    expect(cell.textContent).toContain('drunk: reckless');
    // The way is bold by class, the marker is its own element.
    expect(within(cell).getByTestId('timeline-ask-way').className).toContain(
      'es-timeline-ask-way-changed'
    );
    expect(when.contains(marks[0]!)).toBe(false);
    // An unchanged cell has neither.
    const sober = screen
      .getAllByTestId('timeline-cell')
      .find((c) => c.textContent === 'not drunk: careful')!;
    expect(
      sober.querySelector('[data-testid=timeline-ask-changed]')
    ).toBeNull();
    expect(
      within(sober as HTMLElement).getByTestId('timeline-ask-way').className
    ).not.toContain('changed');
    expect(sober.getAttribute('aria-label')).not.toContain('changed from');
  });

  it('the mark is judged against his previous table answer, not his previous doing', () => {
    const askOf = (play: string) =>
      real.find(
        (r) =>
          r.beat === 'answered' &&
          r.fields?.creature === GAMBLER_ONE &&
          r.fields?.play === play
      )!;
    const party = real.find(
      (r) => r.beat === 'table_step' && r.fields?.actor === WATCH.member
    )!;
    let n = 0;
    const step = (act: string, rows: RecordRow[]) =>
      [...rows, party].map((r) => ({
        ...r,
        id: `Y${String(n++).padStart(4, '0')}`,
        act: `table_move:${act}`,
      }));
    const rows = [
      ...real.filter((r) => r.beat === 'joined'),
      ...step('A', [askOf('careful')]),
      ...step('B', [guardHoldRow]), // another doing between the two asks
      ...step('C', [askOf('careful')]),
      ...step('D', [askOf('reckless')]),
    ];
    const cells = askCells(rows);
    expect(cells.map((c) => c.did!.ask!.way)).toEqual([
      'careful',
      'careful',
      'reckless',
    ]);
    expect(cells.map((c) => c.askChangedFrom ?? null)).toEqual([
      null, // the first answer
      null, // careful again, though another doing came between
      'careful', // careful, then reckless
    ]);
  });
});

describe('a line said to a creature: spoken to, and nothing claimed about a status', () => {
  const NAMES = new Map([
    [GAMBLER_ONE, 'Off-duty gambler'],
    [WATCH.member, 'Toolkit Sandbox Fighter'],
  ]);
  const real = guardTableRunRows();
  function Drawn({
    readBack = guardTablesReadBack(),
  }: {
    readBack?: ReturnType<typeof guardTablesReadBack>;
  }): React.JSX.Element {
    const run = useRunFold(WATCH, draft, { rows: real, notice: undefined });
    return (
      <StudioWatchTimeline
        watch={WATCH}
        run={run}
        draft={draft}
        names={NAMES}
        readBack={readBack}
      />
    );
  }
  const spokenMarks = () => screen.queryAllByTestId('timeline-spoken-to');

  it('the target’s cell says "spoken to"; the hover says who, the option and the line', () => {
    render(<Drawn />);
    // Positive first: a mark is drawn, on gambler-1's row only.
    const marks = spokenMarks();
    expect(marks).toHaveLength(1);
    const cell = marks[0]!.closest(
      '[data-testid=timeline-cell]'
    ) as HTMLElement;
    expect(cell.dataset.member).toBe(GAMBLER_ONE);
    expect(marks[0]!.textContent!.trim()).toBe('spoken to');
    expect(marks[0]!.getAttribute('title')).toBe(
      'spoken to by Toolkit Sandbox Fighter (option pour): “Have one on the house.”'
    );
    expect(cell.getAttribute('aria-label')).toContain(
      'spoken to by Toolkit Sandbox Fighter (option pour)'
    );
  });

  it('claims no status: nothing about drunk is in the mark or the hover', () => {
    render(<Drawn />);
    const mark = spokenMarks()[0]!;
    expect(mark.textContent).not.toMatch(/drunk|status|offered/i);
    expect(mark.getAttribute('title')).not.toMatch(/drunk|status|offered/i);
  });

  // Statements in the engine's real shape (rpg-toolkit#2823). The `line` and
  // the `shared-lines.use` are copied from the golden
  // `conversations-site.readback.json` (its `captain`/`gate-claims` line:
  // `{option, <id>, of}`, `{shared-lines, <id>, speaks-lines-of}`) with the walk
  // site's ids; the golden holds note grants only, so the status grant is the
  // walk site's real `line.grant` (`gives>status:drunk`) with the `{option,
  // pour, of}` connection the engine now adds.
  const grantReadBack = (
    carriers: {
      conversation: string;
      status: string;
      role?: string;
      option?: string;
      /** The branch the grant sits under (default `success`). */
      branch?: 'success' | 'failure';
      /** How many rows the branch holds (default 1). */
      rows?: number;
      /** Also a one-row success branch (so only the branch rule can refuse). */
      otherBranchRow?: boolean;
      receives?: string;
    }[],
    uses: string[] = ['the-rounds']
  ) => {
    const json = JSON.parse(JSON.stringify(guardTablesReadBackJson));
    json.sections.push({
      title: 'Creatures',
      groups: [
        {
          title: 'Off-duty gambler (off-duty-gambler-1)',
          about: { kind: 'creature', id: GAMBLER_ONE },
          statements: uses.map((conversation, i) => ({
            kind: 'shared-lines.use',
            about: { kind: 'creature', id: GAMBLER_ONE },
            sentence: `Off-duty gambler carries the conversation \`${conversation}\`.`,
            path: `room.room.monsterBindings.${GAMBLER_ONE}.options[${i}]`,
            connects: [
              {
                kind: 'shared-lines',
                id: conversation,
                role: 'speaks-lines-of',
              },
            ],
          })),
        },
      ],
    });
    json.sections.push({
      title: 'Conversations',
      groups: carriers.map((c) => ({
        title: c.conversation,
        about: { kind: 'shared-lines', id: c.conversation },
        statements: [
          ...(c.otherBranchRow
            ? [
                {
                  kind: 'line.row',
                  about: { kind: 'shared-lines', id: c.conversation },
                  sentence: 'When the line is said, the carrier answers.',
                  path: `conversations.${c.conversation}.lines[0].${c.branch === 'failure' ? 'success' : 'failure'}[0]`,
                  connects: [],
                },
              ]
            : []),
          // The branch's rows, as the walk read-back's `line.row` (no connections).
          ...Array.from({ length: c.rows ?? 1 }, (_, i) => ({
            kind: 'line.row',
            about: { kind: 'shared-lines', id: c.conversation },
            sentence: 'When the line is said, the carrier answers.',
            path: `conversations.${c.conversation}.lines[0].${c.branch ?? 'success'}[${i}]`,
            connects: [],
          })),
          {
            kind: 'line.grant',
            about: { kind: 'shared-lines', id: c.conversation },
            sentence: `is given the status \`${c.status}\`.`,
            path: `conversations.${c.conversation}.lines[0].${c.branch ?? 'success'}[0].apply_status`,
            connects: [
              {
                kind: 'option',
                id: c.option ?? 'pour',
                role: c.role ?? 'of',
              },
              { kind: 'status', id: c.status, role: 'gives' },
              { kind: 'who', id: c.receives ?? 'spoken_to', role: 'receives' },
            ],
          },
        ],
      })),
    });
    return fromJson(ReadBackSchema, json as JsonValue);
  };
  const spoke = { option: 'pour', target: GAMBLER_ONE, beaten: true };

  it('with no connection naming the line the lookup says nothing (today’s read-back)', () => {
    expect(offeredStatusOf(guardTablesReadBack(), spoke)).toBeNull();
    expect(offeredStatusOf(null, spoke)).toBeNull();
  });

  it('the grant of the line on the carrier the target uses says what it offers, and the hover with it', () => {
    const readBack = grantReadBack([
      { conversation: 'the-rounds', status: 'drunk' },
    ]);
    expect(offeredStatusOf(readBack, spoke)).toBe('drunk');
    render(<Drawn readBack={readBack} />);
    const title = spokenMarks()[0]!.getAttribute('title')!;
    expect(title).toContain('was offered `drunk` by the line');
    expect(title).not.toMatch(/was drunk|became drunk/);
  });

  it('a note’s older `on` connection is not the join', () => {
    const readBack = grantReadBack([
      { conversation: 'the-rounds', status: 'drunk', role: 'on' },
    ]);
    expect(offeredStatusOf(readBack, spoke)).toBeNull();
  });

  it('the same line id on a carrier the target does not use does not join', () => {
    // Positive first: on the carrier he uses it does.
    expect(
      offeredStatusOf(
        grantReadBack([{ conversation: 'the-rounds', status: 'drunk' }]),
        spoke
      )
    ).toBe('drunk');
    // Only another conversation, which he does not use, has a line `pour`.
    expect(
      offeredStatusOf(
        grantReadBack([{ conversation: 'other-rounds', status: 'asleep' }]),
        spoke
      )
    ).toBeNull();
    // And with both present, his own carrier's grant is the one said.
    expect(
      offeredStatusOf(
        grantReadBack([
          { conversation: 'the-rounds', status: 'drunk' },
          { conversation: 'other-rounds', status: 'asleep' },
        ]),
        spoke
      )
    ).toBe('drunk');
  });

  it('two carriers he uses with a line of the same id say nothing', () => {
    const readBack = grantReadBack(
      [
        { conversation: 'the-rounds', status: 'drunk' },
        { conversation: 'other-rounds', status: 'asleep' },
      ],
      ['the-rounds', 'other-rounds']
    );
    expect(offeredStatusOf(readBack, spoke)).toBeNull();
  });

  // The engine's real counter-case, copied from rpg-toolkit's golden
  // `readback/testdata/hail-site.readback.json` (porter's line `guest`): the
  // `line`, its `line.row` and its `line.grant` give `welcomed` to the SPEAKER.
  const hailReadBack = (receives = 'speaker') =>
    fromJson(ReadBackSchema, {
      key: 'hail-site',
      name: 'Hail site',
      sections: [
        {
          title: 'Creatures',
          groups: [
            {
              title: 'Guard (porter)',
              about: { kind: 'creature', id: 'porter' },
              statements: [
                {
                  kind: 'line',
                  about: { kind: 'creature', id: 'porter' },
                  sentence:
                    "The speaker can say the line “We're expected.” (`guest`) to Guard (porter).",
                  path: 'room.room.monsterBindings.porter.options[0]',
                  connects: [
                    { kind: 'creature', id: 'porter', role: 'said-to' },
                    { kind: 'option', id: 'guest', role: 'of' },
                  ],
                },
                {
                  kind: 'line.row',
                  about: { kind: 'creature', id: 'porter' },
                  sentence:
                    "When the line “We're expected.” (`guest`) is said, Guard (porter) answers “In you go.”",
                  path: 'room.room.monsterBindings.porter.options[0].success[0]',
                  connects: [],
                },
                {
                  kind: 'line.grant',
                  about: { kind: 'creature', id: 'porter' },
                  sentence:
                    "When the line “We're expected.” (`guest`) is said, the speaker, whether or not anyone sees them, is given the status “Welcomed” (`welcomed`)",
                  path: 'room.room.monsterBindings.porter.options[0].success[0].apply_status',
                  connects: [
                    { kind: 'status', id: 'welcomed', role: 'gives' },
                    { kind: 'who', id: receives, role: 'receives' },
                    { kind: 'option', id: 'guest', role: 'of' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    } as JsonValue);

  it('a grant to the SPEAKER is not something the one spoken to was offered (the hail site’s porter)', () => {
    const porter = { option: 'guest', target: 'porter', beaten: true };
    // Positive first: the same statements, with the receiver the one spoken to, say it.
    expect(offeredStatusOf(hailReadBack('spoken_to'), porter)).toBe('welcomed');
    // As the engine wrote them (to the speaker), nothing.
    expect(offeredStatusOf(hailReadBack(), porter)).toBeNull();
    // And not to the party in sight: the target is not shown to be among them.
    expect(offeredStatusOf(hailReadBack('party_in_sight'), porter)).toBeNull();
  });

  it('the branch the line took: a failure grant is claimed only when it failed', () => {
    const failureOnly = grantReadBack([
      {
        conversation: 'the-rounds',
        status: 'drunk',
        branch: 'failure',
        otherBranchRow: true,
      },
    ]);
    // Positive first: it failed, the failure row's grant says it.
    expect(offeredStatusOf(failureOnly, { ...spoke, beaten: false })).toBe(
      'drunk'
    );
    // It landed: the failure branch is not claimed.
    expect(offeredStatusOf(failureOnly, { ...spoke, beaten: true })).toBeNull();
    // And a success grant is not claimed when it failed.
    const successOnly = grantReadBack([
      { conversation: 'the-rounds', status: 'drunk' },
    ]);
    expect(offeredStatusOf(successOnly, { ...spoke, beaten: true })).toBe(
      'drunk'
    );
    expect(
      offeredStatusOf(successOnly, { ...spoke, beaten: false })
    ).toBeNull();
    // A beat that does not say how it went names no branch: nothing.
    expect(
      offeredStatusOf(successOnly, { option: 'pour', target: GAMBLER_ONE })
    ).toBeNull();
  });

  it('sibling rows of the landed branch are alternatives: with more than one, nothing is said', () => {
    // Positive first: one row in the branch says it.
    expect(
      offeredStatusOf(
        grantReadBack([
          { conversation: 'the-rounds', status: 'drunk', rows: 1 },
        ]),
        spoke
      )
    ).toBe('drunk');
    // Two rows: the beat does not record which was picked.
    expect(
      offeredStatusOf(
        grantReadBack([
          { conversation: 'the-rounds', status: 'drunk', rows: 2 },
        ]),
        spoke
      )
    ).toBeNull();
  });
});

describe('what a way does, said where it is named', () => {
  const statements = () =>
    guardTablesReadBack().sections.flatMap((sec) =>
      sec.groups.flatMap((g) => g.statements)
    );
  const sentenceOf = (way: string) =>
    statements().find(
      (st) =>
        st.kind === 'game.way' &&
        st.connects.some((c) => c.kind === 'game-way' && c.id === way)
    )!.sentence;
  const onlyThrees = sentenceOf('only-threes');
  const watcher = sentenceOf('watcher');
  const reckless = sentenceOf('reckless');
  const careful = sentenceOf('careful');
  const bestTwo = sentenceOf('best-two');
  const NOT_YET = (way: string) =>
    `\`${way}\`: the read-back does not yet say what this way does.`;
  const waysItems = () =>
    [
      ...within(screen.getByTestId('machine-ways')).getAllByRole('listitem'),
    ].map((li) => li.textContent);
  /** The fixture's JSON, edited by `fn`, as a read-back. */
  const variant = (fn: (json: any) => void) => {
    const json = JSON.parse(JSON.stringify(guardTablesReadBackJson));
    fn(json);
    return fromJson(ReadBackSchema, json as JsonValue);
  };
  const tableGames = (json: any) =>
    json.sections.find((sec: { title: string }) => sec.title === 'Table games');
  const noRecord: RecordFeedSnapshot = {
    notice: undefined,
    rows: guardTableRunRows().filter(
      (r) => r.beat !== 'table' && r.beat !== 'answered'
    ),
  };

  it('the list comes from the read-back alone: the rows name their ways before any ask is on record', () => {
    render(<Harness selected={GAMBLER_ONE} shownFeed={noRecord} />);
    // Positive first: the record holds no `table` beat and no ask.
    expect(noRecord.rows.some((r) => r.beat === 'table')).toBe(false);
    expect(waysItems()).toEqual([reckless, onlyThrees, bestTwo, careful]);
  });

  it('a built-in way shows the engine’s sentence verbatim', () => {
    render(<Harness selected={GAMBLER_ONE} shownFeed={noRecord} />);
    expect(waysItems()).toContain(reckless);
    expect(reckless).toContain(
      'built into the table rules: it keeps only its best die'
    );
    expect(screen.getByText('What these ways do')).toBeTruthy();
  });

  it('gambler-2: the authored watcher and the built-in best-two, the engine’s words', () => {
    render(<Harness selected={GAMBLER_TWO} shownFeed={noRecord} />);
    expect(waysItems()).toEqual([watcher, bestTwo]);
  });

  it('falls back to the record’s table beat when the rows carry no way connection (an older API)', () => {
    const older = variant((json) => {
      for (const sec of json.sections)
        for (const g of sec.groups)
          for (const st of g.statements)
            st.connects = st.connects.filter(
              (c: { kind: string; role: string }) =>
                !(c.kind === 'game-way' && c.role === 'plays')
            );
    });
    // Positive first: with a record the ways are there, from the beat.
    const { unmount } = render(
      <Harness selected={GAMBLER_ONE} readBack={older} />
    );
    expect(waysItems()).toEqual([reckless, onlyThrees, bestTwo, careful]);
    unmount();
    // With no record either, nothing is claimed.
    render(
      <Harness selected={GAMBLER_ONE} readBack={older} shownFeed={noRecord} />
    );
    expect(screen.queryByTestId('machine-ways')).toBeNull();
  });

  it('a way with no statement says the read-back does not yet say; with one it fills in', () => {
    const without = variant((json) => {
      const g = tableGames(json).groups[0];
      g.statements = g.statements.filter(
        (st: { connects: { id: string }[] }) => st.connects[0]!.id !== 'careful'
      );
    });
    const { unmount } = render(
      <Harness selected={GAMBLER_ONE} readBack={without} shownFeed={noRecord} />
    );
    expect(waysItems()).toContain(reckless); // positive first
    expect(waysItems()).toContain(NOT_YET('careful'));
    unmount();
    render(<Harness selected={GAMBLER_ONE} shownFeed={noRecord} />);
    expect(waysItems()).toContain(careful);
    expect(waysItems()).not.toContain(NOT_YET('careful'));
  });

  it('a one-state routine says so, directly above the play list', () => {
    render(<Harness selected={GAMBLER_ONE} />);
    // Positive first: the machine is drawn, with its one box.
    expect(screen.getByText('gambler-one')).toBeTruthy();
    const line = screen.getByTestId('machine-one-state');
    expect(line.textContent).toBe(
      'One state: this routine never changes what it is doing. Its choices are in its lists below.'
    );
    const heading = screen.getByText(
      'His play list: how he plays at a game table'
    );
    expect(
      line.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('a routine with more than one state does not say it never changes', () => {
    const readBack = variant((json) => {
      const group = json.sections
        .find((sec: { title: string }) => sec.title === 'Routines')
        .groups.find((g: { title: string }) => g.title === 'gambler-one');
      const state = group.statements.find(
        (st: { kind: string }) => st.kind === 'routine.state'
      );
      group.statements.push({
        ...state,
        path: state.path.replace('.ready', '.resting'),
        connects: [{ kind: 'state', id: 'resting', role: 'is' }],
      });
    });
    render(<Harness selected={GAMBLER_ONE} readBack={readBack} />);
    // Positive first: the rows are still drawn.
    expect(screen.getByTestId('machine-table-rows')).toBeTruthy();
    expect(screen.queryByTestId('machine-one-state')).toBeNull();
  });

  it('the lookup finds a way by the engine’s connection, not by its path', () => {
    const readBack = guardTablesReadBack();
    expect(wayStatementOf(readBack, 'only-threes')).toBe(onlyThrees);
    expect(wayStatementOf(readBack, 'reckless')).toBe(reckless);
    expect(wayStatementOf(readBack, 'only-threes', 'ladys-favor')).toBe(
      onlyThrees
    );
    expect(wayStatementOf(readBack, 'only-threes', 'another-game')).toBeNull();
    expect(wayStatementOf(readBack, 'no-such-way')).toBeNull();
    expect(gameOfCreature(readBack, GAMBLER_ONE)).toBeNull();
    // The path says one thing, the connection another: the connection wins.
    const moved = variant((json) => {
      const st = tableGames(json).groups[0].statements.find(
        (x: { connects: { id: string }[] }) =>
          x.connects[0]!.id === 'only-threes'
      );
      st.path = 'games.ladys-favor.ways.elsewhere';
    });
    expect(wayStatementOf(moved, 'only-threes')).toBe(onlyThrees);
    expect(wayStatementOf(moved, 'elsewhere')).toBeNull();
    // An older engine names no way by connection: the path still finds it.
    const older = variant((json) => {
      for (const st of tableGames(json).groups[0].statements) st.connects = [];
    });
    expect(wayStatementOf(older, 'only-threes')).toBe(onlyThrees);
  });

  it('a name two games share says nothing (built-ins are said for every game), until the game is known', () => {
    const two = variant((json) => {
      const sec = tableGames(json);
      const copy = JSON.parse(JSON.stringify(sec.groups[0]));
      copy.about = { kind: 'game', id: 'other-game' };
      for (const st of copy.statements) {
        st.about = { kind: 'game', id: 'other-game' };
        st.sentence = `OTHER GAME: ${st.sentence}`;
      }
      sec.groups.push(copy);
    });
    expect(wayStatementOf(two, 'reckless')).toBeNull();
    expect(wayStatementOf(two, 'reckless', 'ladys-favor')).toBe(reckless);
    expect(wayStatementOf(two, 'reckless', 'other-game')).toBe(
      `OTHER GAME: ${reckless}`
    );
  });

  it('the timeline hover and All decisions add the way’s sentence after the row; a way with none adds nothing', () => {
    const start = {
      creatures: [{ id: GAMBLER_ONE, cell: { q: -1, r: 0 } }],
      partyStart: { q: 0, r: 0 },
      self: WATCH.member,
    };
    const textsWith = (readBack: ReturnType<typeof guardTablesReadBack>) =>
      timelineOf(
        start,
        guardTableRunRows(),
        new Map([[GAMBLER_ONE, 'Off-duty gambler']]),
        readBack
      )
        .rows.find((r) => r.id === GAMBLER_ONE)!
        .cells.flatMap((c) => (c.did?.text ? [c.did.text] : []))
        .join(' ');
    const texts = textsWith(guardTablesReadBack());
    const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Positive first: the authored and the built-in way carry the engine's sentence.
    expect(texts).toMatch(
      new RegExp(`weight 2 of 6 · ${esc(onlyThrees)} · record only`)
    );
    expect(texts).toMatch(
      new RegExp(`weight 3 of 6 · ${esc(reckless)} · record only`)
    );
    // A way with no statement: nothing added after its row.
    const without = variant((json) => {
      const g = tableGames(json).groups[0];
      g.statements = g.statements.filter(
        (st: { connects: { id: string }[] }) =>
          st.connects[0]!.id !== 'reckless'
      );
    });
    expect(textsWith(without)).toContain('weight 3 of 6 · record only');
    render(<Harness selected={GAMBLER_ONE} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
    fireEvent.click(screen.getByRole('button', { name: 'All decisions' }));
    const trace = within(screen.getByTestId('watch-trace'));
    expect(
      trace.getAllByText(new RegExp('weight 2 of 6 · Lady')).length
    ).toBeGreaterThan(0);
  });
});

describe('a state that names a play list (ruling 20, rpg-toolkit#2827), on a real run', () => {
  // THE LIVE STATES SITE (encounter v0.324.0, 2026-12-06): gambler-1 is two
  // states, `sober` (plays from `steady`) and `drunk` (from `wild`), moved by
  // the topic `had-a-drink`. The read-back and the record are the real ones
  // (fixtures/guardStatesReadBack.ts, fixtures/guardStatesRun.ts).
  const STATES_WATCH: WatchedRun = { session: 'run-2', member: STATES_PARTY };
  const real = guardStatesRunRows();
  const readBack = guardStatesReadBack();
  const names = new Map([
    [GAMBLER_ONE, 'Off-duty gambler'],
    [STATES_PARTY, 'Toolkit Sandbox Fighter'],
  ]);
  const withoutState = real.filter((r) => r.beat !== 'state');
  const feedOf = (rows: RecordRow[]): RecordFeedSnapshot => ({
    rows,
    notice: undefined,
  });
  function MachineOf({
    selected,
    rows = real,
  }: {
    selected: string;
    rows?: RecordRow[];
  }): React.JSX.Element {
    const run = useRunFold(STATES_WATCH, draft, feedOf(rows));
    if (run.selected !== selected) run.setSelected(selected);
    return (
      <StudioWatch
        watch={STATES_WATCH}
        run={run}
        readBack={readBack}
        names={names}
        onStop={vi.fn()}
        onPlayInGame={vi.fn()}
      />
    );
  }
  function TimelineOf({
    rows = real,
    withReadBack = true,
  }: {
    rows?: RecordRow[];
    withReadBack?: boolean;
  }): React.JSX.Element {
    const run = useRunFold(STATES_WATCH, draft, feedOf(rows));
    return (
      <StudioWatchTimeline
        watch={STATES_WATCH}
        run={run}
        draft={draft}
        names={names}
        readBack={withReadBack ? readBack : null}
      />
    );
  }
  const startOf = {
    creatures: [
      { id: GAMBLER_ONE, cell: { q: -1, r: 0 } },
      { id: GAMBLER_TWO, cell: { q: 1, r: 0 } },
    ],
    partyStart: { q: 0, r: 0 },
    self: STATES_PARTY,
  };
  const cellsOf = (
    rows: RecordRow[] = real,
    rb: typeof readBack | null = readBack
  ) =>
    timelineOf(startOf, rows, names, rb).rows.find((r) => r.id === GAMBLER_ONE)!
      .cells;
  const textsOf = (rows?: RecordRow[], rb?: typeof readBack | null) =>
    cellsOf(rows, rb)
      .flatMap((c) => (c.did?.text ? [c.did.text] : []))
      .join(' ');

  it('the Machine tab: each state names its list on its box, and each list is drawn under the drawing headed by its state', () => {
    render(<MachineOf selected={GAMBLER_ONE} />);
    // Positive first: both states are drawn as boxes.
    const drawing = document.querySelector('[data-machine="gambler-one"]')!;
    expect(drawing).toBeTruthy();
    expect(drawing.textContent).toContain('plays from `steady`');
    expect(drawing.textContent).toContain('plays from `wild`');
    const steady = document.querySelector('ul[data-play-list="steady"]')!;
    const wild = document.querySelector('ul[data-play-list="wild"]')!;
    expect(steady.querySelectorAll('li')).toHaveLength(1);
    expect(wild.querySelectorAll('li')).toHaveLength(3);
    expect(wild.querySelector('li')!.textContent).toContain(
      'plays the way “reckless”'
    );
    expect(
      screen.getByText(
        'His play list `wild`: how he plays at a game table while he is `drunk`'
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        'His play list `steady`: how he plays at a game table while he is `sober`'
      )
    ).toBeTruthy();
    // The ways of every list are said, once each, with the engine's words.
    const ways = [
      ...screen.getByTestId('machine-ways').querySelectorAll('li'),
    ].map((l) => l.textContent);
    expect(ways).toHaveLength(4);
    expect(ways.join(' ')).toContain(
      'named `careful`, built into the table rules'
    );
    expect(ways.join(' ')).toContain(
      'named `only-threes`: it keeps every die showing 3'
    );
    // Two states: no "one state" line.
    expect(screen.queryByTestId('machine-one-state')).toBeNull();
  });

  it('the Machine tab marks the state he is in: his initial state before any state beat, the new one after, and the mismatch only for a recorded state it lacks', () => {
    const marked = () =>
      [
        ...document.querySelectorAll(
          '[data-machine="gambler-one"] [data-selected]'
        ),
      ].map((e) => e.getAttribute('data-state'));
    const MISMATCH = 'its state now is not one of this drawing’s boxes';
    // No state beat on record: he is in his routine's initial state.
    const first = render(
      <MachineOf selected={GAMBLER_ONE} rows={withoutState} />
    );
    // Positive first: the drawing is there with its two boxes.
    expect(
      document.querySelectorAll('[data-machine="gambler-one"] [data-state]')
        .length
    ).toBeGreaterThanOrEqual(2);
    expect(marked()).toEqual(['sober']);
    expect(document.body.textContent).not.toContain(MISMATCH);
    first.unmount();
    // After the state beat: the new state, and the initial one no longer.
    const second = render(<MachineOf selected={GAMBLER_ONE} />);
    expect(marked()).toEqual(['drunk']);
    expect(document.body.textContent).not.toContain(MISMATCH);
    second.unmount();
    // A recorded state the drawing lacks is a real mismatch: said, nothing marked.
    const ghost = real.map((r) =>
      r.beat === 'state' ? { ...r, fields: { ...r.fields, to: 'ghost' } } : r
    );
    render(<MachineOf selected={GAMBLER_ONE} rows={ghost} />);
    expect(marked()).toEqual([]);
    expect(document.body.textContent).toContain(MISMATCH);
  });

  it('an ask cell’s hover says the machine state it asked under, apart from a status condition', () => {
    render(<TimelineOf />);
    const whens = screen.getAllByTestId('timeline-ask-when');
    // Positive first: the states fixture has ask cells with a state before the colon.
    expect(whens.length).toBeGreaterThan(0);
    const titled = whens.filter((w) => w.getAttribute('title'));
    expect(titled.length).toBeGreaterThan(0);
    expect(titled.map((w) => w.getAttribute('title'))).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Asked in the state `(sober|drunk)`/),
      ])
    );
  });

  it('the odds are the numbers the draw ran on: weights at 100%, loaded and of when a percent differs', () => {
    const base = (percent: number) => ({
      play: 'x',
      entry: 0,
      of: 3 * percent + 1 * 100,
      candidates: [
        { entry: 0, weight: 3, percent, loaded: 3 * percent },
        { entry: 1, weight: 1, percent: 100, loaded: 100 },
      ],
    });
    // Positive first: every percent 100, the weights are the draw.
    expect(tableAskWords({ ...base(100) }).detail).toContain('weight 3 of 4');
    // A percent that differs: the draw ran on the loaded numbers, so it says them.
    const detail = tableAskWords({ ...base(50) }).detail;
    expect(detail).toContain('150 of 250 (weight 3 at 50%)');
    expect(detail).not.toContain('weight 3 of 4');
  });

  it('with beats lost, no state on record says nothing of where it began; a later state beat still marks', () => {
    const LOST =
      'the record is incomplete, so this routine’s state is not known';
    const marked = () =>
      [
        ...document.querySelectorAll(
          '[data-machine="gambler-one"] [data-selected]'
        ),
      ].map((e) => e.getAttribute('data-state'));
    const lostFeed = (rows: RecordRow[]): RecordFeedSnapshot => ({
      rows,
      notice: 'Older beats aged out of the record.',
    });
    function LostMachine({ rows }: { rows: RecordRow[] }): React.JSX.Element {
      const run = useRunFold(STATES_WATCH, draft, lostFeed(rows));
      if (run.selected !== GAMBLER_ONE) run.setSelected(GAMBLER_ONE);
      return (
        <StudioWatch
          watch={STATES_WATCH}
          run={run}
          readBack={readBack}
          names={names}
          onStop={vi.fn()}
          onPlayInGame={vi.fn()}
        />
      );
    }
    // Positive first: a whole record marks the initial state (no sentence).
    const whole = render(
      <MachineOf selected={GAMBLER_ONE} rows={withoutState} />
    );
    expect(marked()).toEqual(['sober']);
    expect(document.body.textContent).not.toContain(LOST);
    whole.unmount();
    // Beats lost and no state on record: nothing marked, and it says so.
    const lost = render(<LostMachine rows={withoutState} />);
    expect(
      document.querySelectorAll('[data-machine="gambler-one"] [data-state]')
        .length
    ).toBeGreaterThanOrEqual(2);
    expect(marked()).toEqual([]);
    expect(document.body.textContent).toContain(LOST);
    lost.unmount();
    // Beats lost but a later state beat is present: that state is marked.
    render(<LostMachine rows={real} />);
    expect(marked()).toEqual(['drunk']);
    expect(document.body.textContent).not.toContain(LOST);
  });

  it('the initial-state fallback is per routine: a routine with no state of its own on record is in its initial state while the other has one', () => {
    // A copy of gambler-two's routine, run by gambler-one too (two routines).
    const json = JSON.parse(JSON.stringify(guardStatesReadBackJson));
    const copies: unknown[] = [];
    for (const section of json.sections)
      for (const g of section.groups)
        if (g.about?.kind === 'routine' && g.about.id === 'gambler-two')
          copies.push(
            JSON.parse(
              JSON.stringify(g)
                .replaceAll('gambler-two', 'gambler-three')
                .replaceAll(GAMBLER_TWO, GAMBLER_ONE)
            )
          );
    expect(copies).toHaveLength(1);
    json.sections
      .find((sec: any) =>
        sec.groups.includes(
          sec.groups.find((g: any) => g.about?.id === 'gambler-two')
        )
      )
      .groups.push(copies[0]);
    const two = fromJson(ReadBackSchema, json as JsonValue);
    const member = (state?: string) => ({
      id: GAMBLER_ONE,
      cell: null,
      party: false,
      state,
      roles: {},
    });
    const by = (state?: string, incomplete = false) =>
      Object.fromEntries(
        machinesRunBy(two, member(state), null, incomplete).map((m) => [
          m.routine,
          m,
        ])
      );
    // Positive first: both routines are drawn.
    expect(Object.keys(by('drunk'))).toEqual(
      expect.arrayContaining(['gambler-one', 'gambler-three'])
    );
    // A state of gambler-one's routine on record: the other routine, with none
    // of its own, is in ITS initial state, not a mismatch.
    const withState = by('drunk');
    expect(withState['gambler-one']!.live).toBe('state:drunk');
    expect(withState['gambler-three']!.live).not.toBeNull();
    expect(
      withState['gambler-three']!.layout.boxes.find(
        (b) => b.id === withState['gambler-three']!.live
      )!.state.initial
    ).toBe(true);
    // With beats lost the other routine says it does not know instead.
    const lost = by('drunk', true);
    expect(lost['gambler-one']!.live).toBe('state:drunk');
    expect(lost['gambler-three']!.live).toBeNull();
    expect(lost['gambler-three']!.stateUnknown).toBe(true);
    // A recorded state NO drawing has is a mismatch for every routine.
    const ghost = by('ghost');
    expect(ghost['gambler-one']!.live).toBeNull();
    expect(ghost['gambler-three']!.live).toBeNull();
    expect(ghost['gambler-three']!.stateUnknown).toBe(false);
  });

  it('a state name shared by two of his routines is not marked from a state beat that names no routine', () => {
    const json = JSON.parse(JSON.stringify(guardStatesReadBackJson));
    // A copy of gambler-one's routine under another id: the same state names.
    for (const section of json.sections) {
      const g = section.groups.find(
        (x: any) => x.about?.kind === 'routine' && x.about.id === 'gambler-one'
      );
      if (g) {
        section.groups.push(
          JSON.parse(
            JSON.stringify(g).replaceAll('gambler-one', 'gambler-copy')
          )
        );
        break;
      }
    }
    const shared = fromJson(ReadBackSchema, json as JsonValue);
    const member = (state?: string) => ({
      id: GAMBLER_ONE,
      cell: null,
      party: false,
      state,
      roles: {},
    });
    const by = (rb: typeof shared, state?: string) =>
      Object.fromEntries(
        machinesRunBy(rb, member(state)).map((m) => [m.routine, m])
      );
    // Positive first: with one routine owning the name it is marked as before.
    const single = by(readBack, 'drunk');
    expect(single['gambler-one']!.live).toBe('state:drunk');
    expect(single['gambler-one']!.stateAmbiguous).toBe(false);
    // Two routines drawing `drunk`: neither is marked, and it says which is unknown.
    const both = by(shared, 'drunk');
    expect(Object.keys(both)).toEqual(
      expect.arrayContaining(['gambler-one', 'gambler-copy'])
    );
    for (const id of ['gambler-one', 'gambler-copy']) {
      expect(both[id]!.live).toBeNull();
      expect(both[id]!.stateAmbiguous).toBe(true);
    }
    // A role state naming a role still marks (it names whose it is).
    const roled = machinesRunBy(shared, {
      ...member(undefined),
      roles: { r: 'drunk' },
    });
    expect(roled.map((m) => m.live)).toEqual(['state:drunk', 'state:drunk']);
  });

  it('gambler-2 is unchanged: one state, his own `table` list, his pot condition', () => {
    render(<MachineOf selected={GAMBLER_TWO} />);
    expect(
      screen.getByText('His play list: how he plays at a game table')
    ).toBeTruthy();
    expect(document.querySelectorAll('[data-play-list]')).toHaveLength(1);
    expect(document.querySelector('[data-play-list="table"]')).toBeTruthy();
    expect(screen.getByTestId('machine-one-state')).toBeTruthy();
    expect(document.querySelector('[data-machine]')!.textContent).not.toContain(
      'plays from'
    );
    expect(
      document.querySelector('[data-play-list="table"] li')!.textContent
    ).toContain("the asker's `pot` is at least 40");
  });

  it('the row is named from the beat: row 3 of `wild` (state `drunk`) of `gambler-one`, not by binding order', () => {
    const texts = textsOf();
    // Positive first: the sober ask, in its own list.
    expect(texts).toContain(
      'row 1 of `steady` (state `sober`) of `gambler-one`'
    );
    expect(texts).toContain('row 3 of `wild` (state `drunk`) of `gambler-one`');
    expect(texts).toContain('row 2 of `wild` (state `drunk`) of `gambler-one`');
    expect(texts).toContain('row 1 of `wild` (state `drunk`) of `gambler-one`');
    // With no read-back at all the beat still names its row.
    expect(textsOf(real, null)).toContain(
      'row 3 of `wild` (state `drunk`) of `gambler-one`'
    );
    // The beat's own `from` (a second routine's list starting at 4: the real
    // ask with its `from` edited), whatever a binding-order count would say.
    const shifted = real.map((r) =>
      r.beat === 'answered' && r.fields?.list === 'wild' && r.fields.entry === 0
        ? { ...r, fields: { ...r.fields, entry: 4, from: 4 } }
        : r
    );
    expect(textsOf(shifted)).toContain(
      'row 1 of `wild` (state `drunk`) of `gambler-one`'
    );
    expect(textsOf(shifted)).not.toContain('answer 5');
  });

  it('the ask cell shows the state where it showed the conditions', () => {
    render(<TimelineOf />);
    const texts = screen
      .getAllByTestId('timeline-cell')
      .map((c) => c.textContent ?? '');
    // Positive first: the sober ask, in its state.
    expect(texts.some((t) => t.endsWith('sober: careful'))).toBe(true);
    expect(texts.some((t) => t.endsWith('drunk: reckless +2'))).toBe(true);
  });

  it('a `state` beat is a band with words: "sober → drunk", and the authored reason on hover', () => {
    render(<TimelineOf />);
    const bands = screen.getAllByTestId('timeline-band');
    // Positive first: a band is drawn.
    expect(bands.length).toBeGreaterThan(0);
    const band = bands.find((b) => b.dataset.change === 'sober → drunk')!;
    expect(band.textContent).toBe('sober → drunk');
    expect(band.getAttribute('title')).toBe('state drunk: he has had a drink');
    for (const b of bands.filter((x) => x !== band))
      expect(b.dataset.change).toBeUndefined();
  });

  it('the line is "spoken to" on his row, claiming no status (the line only tells a topic)', () => {
    render(<TimelineOf />);
    const marks = screen.getAllByTestId('timeline-spoken-to');
    expect(marks).toHaveLength(1);
    expect(marks[0]!.getAttribute('title')).toBe(
      'spoken to by Toolkit Sandbox Fighter (option pour): “Have one on the house.”'
    );
  });

  it('an older beat (no routine) keeps the binding-order count', () => {
    const old = guardTableRunRows();
    const text = timelineOf(
      {
        creatures: [{ id: GAMBLER_ONE, cell: { q: -1, r: 0 } }],
        partyStart: { q: 0, r: 0 },
        self: WATCH.member,
      },
      old,
      names,
      guardTablesReadBack()
    )
      .rows.find((r) => r.id === GAMBLER_ONE)!
      .cells.flatMap((c) => (c.did?.text ? [c.did.text] : []))
      .join(' ');
    expect(text).toContain('row 4 of `gambler-one`');
  });
});

describe('a table ask’s row is numbered the way the Machine tab numbers it', () => {
  // Gambler-1 bound to a second routine with table rows after `gambler-one`
  // (4 rows): `gambler-extra`, a copy of the real `gambler-two` statements
  // renamed. The beat's entry counts the rows of both, in binding order.
  const twoRoutines = () => {
    const json = JSON.parse(JSON.stringify(guardTablesReadBackJson)) as {
      sections: {
        groups: { title: string; about: unknown; statements: unknown[] }[];
      }[];
    };
    const creatures = json.sections[0]!.groups.find((g) =>
      g.title.includes('gambler-1')
    )!;
    const bound = creatures.statements[0] as {
      path: string;
      sentence: string;
      connects: { kind: string; id: string; role: string }[];
    };
    creatures.statements.push({
      ...bound,
      path: bound.path.replace('behaviors[0]', 'behaviors[1]'),
      sentence: bound.sentence.replaceAll('gambler-one', 'gambler-extra'),
      connects: [{ kind: 'routine', id: 'gambler-extra', role: 'uses' }],
    });
    const two = json.sections[1]!.groups.find(
      (g) => g.title === 'gambler-two'
    )!;
    json.sections[1]!.groups.push(
      JSON.parse(JSON.stringify(two).replaceAll('gambler-two', 'gambler-extra'))
    );
    return fromJson(ReadBackSchema, json as unknown as JsonValue);
  };

  it('one routine: the entry and the tab agree', () => {
    expect(askRowOf(guardTablesReadBack(), GAMBLER_ONE, 3)).toEqual({
      routine: 'gambler-one',
      row: 4,
    });
  });

  it('two routines: an ask landing in the second reads as that routine’s own row 1', () => {
    const readBack = twoRoutines();
    // Positive first: an entry in the first routine is unchanged.
    expect(askRowOf(readBack, GAMBLER_ONE, 3)).toEqual({
      routine: 'gambler-one',
      row: 4,
    });
    expect(askRowOf(readBack, GAMBLER_ONE, 4)).toEqual({
      routine: 'gambler-extra',
      row: 1,
    });
    expect(askRowOf(readBack, GAMBLER_ONE, 5)).toEqual({
      routine: 'gambler-extra',
      row: 2,
    });
    // Past every row: no claim.
    expect(askRowOf(readBack, GAMBLER_ONE, 6)).toBeNull();
  });

  it('the timeline says it: entry 4 is row 1 of the second routine, not "row 5"', () => {
    const rows = guardTableRunRows();
    const sober = rows.find(
      (r) =>
        r.beat === 'answered' &&
        r.fields?.creature === GAMBLER_ONE &&
        r.fields?.play === 'careful'
    )!;
    const second = {
      ...sober,
      fields: { ...sober.fields, entry: 4, path: [4], play: 'watcher' },
    };
    const start = {
      creatures: [{ id: GAMBLER_ONE, cell: { q: -1, r: 0 } }],
      partyStart: { q: 0, r: 0 },
      self: WATCH.member,
    };
    const text = timelineOf(
      start,
      rows.map((r) => (r === sober ? second : r)),
      new Map([[GAMBLER_ONE, 'Off-duty gambler']]),
      twoRoutines()
    )
      .rows.find((r) => r.id === GAMBLER_ONE)!
      .cells.flatMap((c) => (c.did?.text ? [c.did.text] : []))
      .join(' ');
    expect(text).toContain('row 1 of `gambler-extra`');
    expect(text).not.toContain('row 5');
  });

  // Gambler-1's bindings built on the real read-back: `bind` adds a
  // `creature.routine` statement (a copy of his real one, with the routine
  // and the place changed); `routines` adds routines that are copies of the
  // real `gambler-two` (with or without its `table` rows); `reverse` lists
  // his statements in the opposite order.
  const readBackWith = ({
    bind,
    routines = [],
    reverse = false,
  }: {
    bind: { routine: string; path: string }[];
    routines?: { id: string; rows: boolean }[];
    reverse?: boolean;
  }) => {
    const json = JSON.parse(JSON.stringify(guardTablesReadBackJson)) as {
      sections: {
        groups: {
          title: string;
          statements: {
            kind: string;
            path: string;
            sentence: string;
            connects: { kind: string; id: string; role: string }[];
          }[];
        }[];
      }[];
    };
    const creatures = json.sections[0]!.groups.find((g) =>
      g.title.includes('gambler-1')
    )!;
    const real = creatures.statements[0]!;
    for (const b of bind)
      creatures.statements.push({
        ...real,
        path: b.path,
        connects: [{ kind: 'routine', id: b.routine, role: 'uses' }],
      });
    if (reverse) creatures.statements.reverse();
    const two = json.sections[1]!.groups.find(
      (g) => g.title === 'gambler-two'
    )!;
    for (const r of routines) {
      const copy = JSON.parse(
        JSON.stringify(two).replaceAll('gambler-two', r.id)
      ) as typeof two;
      if (!r.rows)
        copy.statements = copy.statements.filter(
          (st) => st.kind !== 'routine.row'
        );
      json.sections[1]!.groups.push(copy);
    }
    return fromJson(ReadBackSchema, json as unknown as JsonValue);
  };
  const place = (n: number) =>
    `room.room.monsterBindings.${GAMBLER_ONE}.behaviors[${n}]`;

  it('numbers by the binding place, whatever order the statements are listed in', () => {
    const readBack = readBackWith({
      bind: [{ routine: 'gambler-extra', path: place(1) }],
      routines: [{ id: 'gambler-extra', rows: true }],
      reverse: true,
    });
    // Positive first: the statements really are listed the other way round.
    const listed = readBack.sections[0]!.groups.find((g) =>
      g.title.includes('gambler-1')
    )!.statements;
    expect(listed[0]!.path).toBe(place(1));
    expect(askRowOf(readBack, GAMBLER_ONE, 3)).toEqual({
      routine: 'gambler-one',
      row: 4,
    });
    expect(askRowOf(readBack, GAMBLER_ONE, 4)).toEqual({
      routine: 'gambler-extra',
      row: 1,
    });
  });

  it('a bound routine with no table rows counts for none of the entries', () => {
    const readBack = readBackWith({
      bind: [
        { routine: 'gambler-empty', path: place(1) },
        { routine: 'gambler-extra', path: place(2) },
      ],
      routines: [
        { id: 'gambler-empty', rows: false },
        { id: 'gambler-extra', rows: true },
      ],
    });
    expect(askRowOf(readBack, GAMBLER_ONE, 3)).toEqual({
      routine: 'gambler-one',
      row: 4,
    });
    expect(askRowOf(readBack, GAMBLER_ONE, 4)).toEqual({
      routine: 'gambler-extra',
      row: 1,
    });
    expect(askRowOf(readBack, GAMBLER_ONE, 5)).toEqual({
      routine: 'gambler-extra',
      row: 2,
    });
    expect(askRowOf(readBack, GAMBLER_ONE, 6)).toBeNull();
  });

  it('a routine bound twice makes no claim, and the timeline says only the answer’s number', () => {
    const twice = readBackWith({
      bind: [{ routine: 'gambler-one', path: place(1) }],
    });
    // Positive first: bound once, the row is claimed.
    expect(askRowOf(guardTablesReadBack(), GAMBLER_ONE, 3)).not.toBeNull();
    expect(askRowOf(twice, GAMBLER_ONE, 3)).toBeNull();
    const start = {
      creatures: [{ id: GAMBLER_ONE, cell: { q: -1, r: 0 } }],
      partyStart: { q: 0, r: 0 },
      self: WATCH.member,
    };
    const text = timelineOf(
      start,
      guardTableRunRows(),
      new Map([[GAMBLER_ONE, 'Off-duty gambler']]),
      twice
    )
      .rows.find((r) => r.id === GAMBLER_ONE)!
      .cells.flatMap((c) => (c.did?.text ? [c.did.text] : []))
      .join(' ');
    expect(text).toContain('answer 4 of its table rows');
    expect(text).not.toContain('row 4 of `gambler-one`');
  });

  it('a binding with no place ends the search: no claim, not a skipped binding', () => {
    const readBack = readBackWith({
      bind: [{ routine: 'gambler-extra', path: '' }],
      routines: [{ id: 'gambler-extra', rows: true }],
    });
    // Skipping the unplaced binding would still claim "row 4 of gambler-one".
    expect(askRowOf(readBack, GAMBLER_ONE, 3)).toBeNull();
  });

  it('says nothing when the binding order is not in the read-back', () => {
    const json = JSON.parse(JSON.stringify(guardTablesReadBackJson));
    json.sections[0].groups[0].statements[0].path = 'somewhere.else';
    const readBack = fromJson(ReadBackSchema, json as JsonValue);
    expect(askRowOf(readBack, GAMBLER_ONE, 3)).toBeNull();
    expect(askRowOf(null, GAMBLER_ONE, 3)).toBeNull();
  });
});

describe('the refusal words, set apart', () => {
  it('several refusals each read as their own sentence', () => {
    render(
      <Harness
        selected={GAMBLER_ONE}
        readBack={null}
        refusals={[
          { place: 'File key', message: 'that key is a reference' },
          { place: 'Games', message: 'a table has no game' },
        ]}
      />
    );
    expect(
      screen.getByText(
        /File key: that key is a reference · Games: a table has no game/
      )
    ).toBeTruthy();
  });

  it('the server’s reason comes first, then the refusal', () => {
    render(
      <Harness
        selected={GAMBLER_ONE}
        readBack={null}
        serverReason="Authoring is off on this server."
        refusals={[{ place: 'File key', message: 'that key is a reference' }]}
      />
    );
    const text = screen.getByText(
      /Authoring is off on this server\./
    ).textContent!;
    expect(text.indexOf('Authoring is off')).toBe(0);
    expect(text).toContain(
      'The site is also refused: File key: that key is a reference'
    );
    expect(text).not.toContain('The site is refused, so');
  });
});

describe('All decisions counts the table asks', () => {
  it('lists each of gambler-1’s asks, labelled as a table ask', () => {
    render(<Harness selected={GAMBLER_ONE} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
    fireEvent.click(screen.getByRole('button', { name: 'All decisions' }));
    expect(
      screen.getByText(/3 recorded decisions across the run/)
    ).toBeTruthy();
    const trace = within(screen.getByTestId('watch-trace'));
    expect(trace.getAllByText(/Table ask/)).toHaveLength(3);
    expect(trace.getByText(/asked how it plays → reckless/)).toBeTruthy();
    expect(trace.getByText(/asked how it plays → careful/)).toBeTruthy();
    expect(
      trace.getAllByText(
        /row 4 of `gambler-one` · when not status drunk · weight 1 of 1/
      ).length
    ).toBeGreaterThan(0);
    expect(
      trace.getAllByText(/when status drunk · weight 3 of 6/).length
    ).toBeGreaterThan(0);
  });
});
