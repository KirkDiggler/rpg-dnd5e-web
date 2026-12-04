/**
 * WATCH A RUN's panel (rpg-project#1004): selecting a creature draws the
 * machine it runs with the state the record says it is in now marked, and
 * its own record entries; the step control rewinds the mark. The machine
 * is the engine's castle read-back (`gate-1` runs `gate-1-policy`); the
 * beats are hand-built in the toolkit's wire shape.
 */
import type {
  RecordFeedSnapshot,
  RecordRow,
} from '@/components/session/recordFeed';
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
  useRunFold,
  WATCH_DEV_ONLY_SENTENCE,
  watchUnavailableReason,
  type WatchedRun,
} from './runWatch';
import { StudioWatch } from './StudioWatch';
import { NAMES as TABLE_NAMES, tableRunRows } from './tableRun.test-fixtures';

afterEach(cleanup);

const WATCH: WatchedRun = { session: 'run-1', member: 'hero' };
const row = (
  id: string,
  act: string,
  beat: string,
  fields: Record<string, unknown>
): RecordRow => ({ id, at: 1n, act, beat, fields: { beat, ...fields } });

const rows: RecordRow[] = [
  row('1', 'move:1', 'moved', { member: 'hero', position: { x: 2, y: 2 } }),
  row('2', 'move:1', 'state', {
    member: 'gate-1',
    from: 'posted',
    to: 'alert',
    reason: 'heard a step',
  }),
  row('3', 'move:2', 'moved', { member: 'hero', position: { x: 6, y: 2 } }),
  row('4', 'time:3', 'state', {
    member: 'gate-1',
    from: 'alert',
    to: 'challenged',
    reason: 'the stranger came close',
  }),
];
const feed: RecordFeedSnapshot = { rows, notice: undefined };
const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Watch', items: [], groups: [] },
  'room'
);

function Harness({
  selected,
  names,
  onPlayInGame = vi.fn(),
  shownFeed = feed,
}: {
  shownFeed?: RecordFeedSnapshot;
  selected: string;
  names?: ReadonlyMap<string, string>;
  onPlayInGame?: () => void;
}): React.JSX.Element {
  const run = useRunFold(WATCH, draft, shownFeed);
  if (run.selected !== selected) run.setSelected(selected);
  return (
    <StudioWatch
      watch={WATCH}
      run={run}
      readBack={castleMachinesReadBack()}
      names={names}
      onStop={vi.fn()}
      onPlayInGame={onPlayInGame}
    />
  );
}

const liveBox = () =>
  document.querySelector('[data-machine="gate-1-policy"] [data-selected]');

describe('StudioWatch', () => {
  it('selecting a creature marks its live state on its machine and shows its trace', () => {
    render(<Harness selected="gate-1" />);
    expect(screen.getByTestId('watch-state').textContent).toBe('challenged');
    expect(liveBox()?.getAttribute('data-state')).toBe('challenged');
    expect(screen.getByText(/the stranger came close/)).toBeTruthy();
    // Its record: the acts holding its own beats; the party's second walk,
    // which names only the party, is not among them.
    fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
    const acts = [...document.querySelectorAll('[data-act-key]')].map((li) =>
      li.getAttribute('data-act-key')
    );
    expect(acts).toContain('time:3');
    expect(acts).not.toContain('move:2');
  });

  it('stepping back moves the mark to the earlier state; Live returns', () => {
    render(<Harness selected="gate-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('watch-step').textContent).toContain('step 1');
    expect(liveBox()?.getAttribute('data-state')).toBe('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('watch-step').textContent).toContain('the start');
    expect(liveBox()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Live' }));
    expect(liveBox()?.getAttribute('data-state')).toBe('challenged');
  });
});

it('marks the fired arrow and the destination box in ordinary Watch, only on the step that fired', () => {
  const decision = row('decision', 'move:1', 'behavior_decision', {
    member: 'gate-1',
    outcomes: [
      {
        id: 'body',
        committed: true,
        step: {
          fired: true,
          from: 'posted',
          to: 'alert',
          on: 'heard',
          transitions: [{ selected: true, index: 5 }],
        },
      },
    ],
  });
  const shownFeed = {
    ...feed,
    rows: [
      ...rows.slice(0, 2),
      decision,
      row('late', 'move:1', 'state', { member: 'gate-1', to: 'challenged' }),
      ...rows.slice(2),
    ],
  };
  render(<Harness selected="gate-1" shownFeed={shownFeed} />);
  const edge = () =>
    document.querySelector(
      '[data-machine="gate-1-policy"] .es-machine-step[data-fired]'
    );
  expect(edge()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(edge()?.getAttribute('data-beat')).toBe('heard');
  expect(
    document.querySelector('[data-state="challenged"][data-selected]')
  ).toBeTruthy();
  expect(
    edge()?.querySelector('[marker-end]')?.getAttribute('marker-end')
  ).toContain('fired');
  fireEvent.click(edge()!);
  expect(
    screen.getByRole('tab', { name: 'Trace' }).getAttribute('aria-selected')
  ).toBe('true');
  expect(screen.getByRole('heading', { name: /Heard a sound/ })).toBeTruthy();
  expect(screen.getByText(/posted → alert/)).toBeTruthy();
  // Inspecting the exact evidence didn't rewind past the later state row.
  fireEvent.click(screen.getByRole('tab', { name: 'Machine' }));
  expect(screen.getByTestId('watch-state').textContent).toBe('challenged');
  fireEvent.click(screen.getByRole('button', { name: 'Live' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
  fireEvent.click(screen.getByRole('button', { name: 'All decisions' }));
  expect(screen.getByTestId('watch-step').textContent).toContain('Live');
  fireEvent.click(screen.getByRole('button', { name: 'Go to this moment' }));
  expect(screen.getByTestId('watch-step').textContent).toContain('step 1');
  fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
  expect(
    within(screen.getByRole('dialog')).getByRole('heading', {
      name: /Heard a sound/,
    })
  ).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Machine' }));
  expect(screen.getByTestId('watch-state').textContent).toBe('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Live' }));
  expect(edge()).toBeNull();
});

it('marks the recorded hail inside ready without inventing an arrow; opens that decision, not its later speech', () => {
  const decision = row('captain-decision', 'move:1', 'behavior_decision', {
    member: 'captain',
    outcomes: [
      {
        id: 'policy',
        committed: true,
        selected: true,
        step: {
          before: 'ready',
          after: 'ready',
          from: '',
          to: '',
          on: 'approached',
          fired: true,
          transitions: [{ index: 3, selected: true }],
        },
      },
      {
        id: 'gate',
        committed: true,
        step: {
          before: 'posted',
          after: 'posted',
          fired: false,
          on: 'approached',
          transitions: [],
        },
      },
    ],
  });
  render(
    <Harness
      selected="captain"
      shownFeed={{
        ...feed,
        rows: [
          rows[0]!,
          row('ready', 'move:1', 'state', { member: 'captain', to: 'ready' }),
          decision,
          row('said', 'move:1', 'speech', {
            speaker: 'captain',
            words: 'Speak.',
          }),
          rows[2]!,
        ],
      }}
    />
  );
  expect(document.querySelector('[data-fired]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  const line = document.querySelector(
    '[data-machine="captain-policy"] .es-machine-line[data-fired]'
  );
  expect(line?.textContent).toMatch(/approached/);
  expect(document.querySelector('.es-machine-step[data-fired]')).toBeNull();
  fireEvent.click(line!);
  expect(
    screen
      .getByRole('article', { name: 'Decision evidence' })
      .getAttribute('data-record-id')
  ).toBe('captain-decision');
  expect(screen.getByText(/Stayed in ready/)).toBeTruthy();
});

describe('StudioWatch steps as the record ages', () => {
  it('a chosen step stays the same verb when older rows leave the feed', () => {
    // An earlier party walk the feed will drop.
    const older: RecordFeedSnapshot = {
      ...feed,
      rows: [
        row('0', 'move:0', 'moved', {
          member: 'hero',
          position: { x: 1, y: 2 },
        }),
        ...rows,
      ],
    };
    const { rerender } = render(
      <Harness selected="gate-1" shownFeed={older} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    // Chosen: the walk `move:1`, gate-1 alert.
    expect(liveBox()?.getAttribute('data-state')).toBe('alert');
    // The feed drops its oldest row; held by index, the same number would
    // now name the later walk (`challenged`).
    rerender(<Harness selected="gate-1" shownFeed={feed} />);
    expect(liveBox()?.getAttribute('data-state')).toBe('alert');
    expect(screen.queryByTestId('watch-aged-out')).toBeNull();
  });

  it('a chosen step that aged out falls back to the earliest held, and says so', () => {
    const { rerender } = render(<Harness selected="gate-1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    rerender(
      <Harness selected="gate-1" shownFeed={{ ...feed, rows: rows.slice(2) }} />
    );
    expect(screen.getByTestId('watch-aged-out').textContent).toContain(
      'no longer in the record'
    );
    expect(screen.getByTestId('watch-step').textContent).toContain('the start');
  });
});

describe('StudioWatch names and the game', () => {
  it('says a creature by its name, its id only when it has none', () => {
    render(
      <Harness selected="gate-1" names={new Map([['gate-1', 'Gate guard']])} />
    );
    expect(
      screen.getByRole('group', { name: 'Creature Gate guard' })
    ).toBeTruthy();
    cleanup();
    render(<Harness selected="gate-1" />);
    expect(screen.getByRole('group', { name: 'Creature gate-1' })).toBeTruthy();
  });

  it('Play in the game hands this tab to the game for the watched run', () => {
    const onPlayInGame = vi.fn();
    render(<Harness selected="gate-1" onPlayInGame={onPlayInGame} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play in the game' }));
    expect(onPlayInGame).toHaveBeenCalledOnce();
  });
});

describe('watch availability', () => {
  it('is development only, and says why elsewhere', () => {
    expect(watchUnavailableReason('development')).toBeNull();
    expect(watchUnavailableReason('production')).toBe(WATCH_DEV_ONLY_SENTENCE);
  });
});

describe('StudioWatch: one step from the Layout (rpg-project#1006)', () => {
  function Stepped({
    stepping,
  }: {
    stepping: { busy: boolean; refusal: string | null; fight: boolean };
  }): React.JSX.Element {
    const run = useRunFold(WATCH, draft, feed);
    return (
      <StudioWatch
        watch={WATCH}
        run={run}
        stepping={stepping}
        readBack={null}
        onStop={vi.fn()}
        onPlayInGame={vi.fn()}
      />
    );
  }

  it('a refused step shows the engine’s sentence; no fight line', () => {
    render(
      <Stepped
        stepping={{
          busy: false,
          refusal: 'move destination: cell is not walkable',
          fight: false,
        }}
      />
    );
    expect(screen.getByTestId('watch-step-refusal').textContent).toContain(
      'move destination: cell is not walkable'
    );
    expect(screen.queryByTestId('watch-step-fight')).toBeNull();
  });

  it('a Live refusal is not shown while stepped back in history', () => {
    render(
      <Stepped stepping={{ busy: false, refusal: 'Blocked.', fight: true }} />
    );
    expect(screen.getByTestId('watch-step-refusal')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByTestId('watch-step-refusal')).toBeNull();
    expect(screen.queryByTestId('watch-step-fight')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Live' }));
    expect(screen.getByTestId('watch-step-refusal')).toBeTruthy();
  });

  it('a fight says moves in a fight are made in the game, beside Play in the game', () => {
    render(
      <Stepped
        stepping={{
          busy: false,
          refusal: 'Not your turn — movement is locked.',
          fight: true,
        }}
      />
    );
    expect(screen.getByTestId('watch-step-fight').textContent).toContain(
      'Moves in a fight are made in the game.'
    );
    expect(
      screen.getByRole('button', { name: 'Play in the game' })
    ).toBeTruthy();
  });
});

describe('StudioWatch: what was said and who held the way (rpg-project#1006)', () => {
  const said: RecordRow[] = [
    row('1', 'move:1', 'moved', { member: 'hero', position: { x: 2, y: 2 } }),
    row('2', 'move:1', 'speech', {
      utterance: 'u1',
      speaker: 'gate-1',
      to: 'hero',
      words: 'Easy there, friend.',
      loudness: 'speak',
    }),
    row('3', 'move:2', 'barred', {
      mover: 'hero',
      barrier: 'gate-1',
      door: 'gate',
      verb: 'open',
    }),
    row('4', 'move:2', 'speech', {
      utterance: 'u2',
      speaker: 'gate-2',
      words: 'Halt!',
      loudness: 'shout',
    }),
  ];
  const names = new Map([['gate-1', 'Guard']]);
  function Said(): React.JSX.Element {
    const run = useRunFold(WATCH, draft, { rows: said, notice: undefined });
    return (
      <StudioWatch
        watch={WATCH}
        run={run}
        readBack={null}
        names={names}
        onStop={vi.fn()}
      />
    );
  }
  const lines = () =>
    [...screen.getByTestId('watch-said').querySelectorAll('li')].map(
      (li) => li.textContent
    );

  it('lists every speaker’s lines, newest last, with nothing selected', () => {
    render(<Said />);
    expect(lines()).toEqual([
      'Guard says to hero: “Easy there, friend.”',
      'Gate-2 shouts: “Halt!”',
    ]);
    expect(screen.getByTestId('watch-barred').textContent).toBe(
      'Guard (gate-1) holds this door (open)'
    );
  });

  it('at a past step, only what had been said by then, and that step’s bumps', () => {
    render(<Said />);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(lines()).toEqual(['Guard says to hero: “Easy there, friend.”']);
    expect(screen.queryByTestId('watch-barred')).toBeNull();
  });
});

describe('StudioWatch layout (rpg-project#1006)', () => {
  function Panel({
    onResize = vi.fn(),
  }: {
    onResize?: (width: number | null) => void;
  }): React.JSX.Element {
    const run = useRunFold(WATCH, draft, feed);
    if (run.selected !== 'gate-1') run.setSelected('gate-1');
    return (
      <StudioWatch
        watch={WATCH}
        run={run}
        readBack={null}
        names={new Map([['hero', 'Aldric']])}
        onStop={vi.fn()}
        width={600}
        onResize={onResize}
      />
    );
  }

  it('says whose run it is; the run and seat ids wait behind Run details', () => {
    render(<Panel />);
    expect(
      screen.getByRole('heading', { name: 'Watching a run · Aldric' })
    ).toBeTruthy();
    const details = screen.getByTestId(
      'watch-run-details'
    ) as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('run-1');
    expect((screen.getByTestId('watch-said') as HTMLDetailsElement).open).toBe(
      false
    );
    expect(
      (screen.getByTestId('watch-creature') as HTMLDetailsElement).open
    ).toBe(true);
    expect(screen.queryByTestId('watch-trace')).toBeNull();
  });

  it('the panel’s edge resizes it from the keyboard, and a double-click resets it', () => {
    const onResize = vi.fn<(width: number | null) => void>();
    render(<Panel onResize={onResize} />);
    const edge = screen.getByRole('separator', {
      name: 'Resize the watch panel',
    });
    fireEvent.keyDown(edge, { key: 'ArrowLeft' });
    expect(onResize).toHaveBeenLastCalledWith(616);
    fireEvent.doubleClick(edge);
    expect(onResize).toHaveBeenLastCalledWith(null);
  });
});

describe('StudioWatch: the trace has room (rpg-project#1011)', () => {
  it('Expand opens the trace with the step controls; Escape closes it and focus returns', () => {
    render(<Harness selected="gate-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
    const expand = screen.getByRole('button', { name: 'Expand' });
    expand.focus();
    fireEvent.click(expand);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Back');
    expect(screen.getByTestId('watch-expanded-step').textContent).toContain(
      'Live'
    );
    // The trace itself, inside the pop-up.
    expect(within(dialog).getByLabelText('Filter by beat')).toBeTruthy();
    expect(within(dialog).getByRole('list', { name: 'Record' })).toBeTruthy();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(expand);
  });

  it('the Back in the pop-up walks the run', () => {
    render(<Harness selected="gate-1" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    expect(screen.getByTestId('watch-expanded-step').textContent).not.toContain(
      'Live'
    );
  });
});

describe('StudioWatch, a game table selected on the timeline (rpg-project#1529)', () => {
  const TWATCH: WatchedRun = { session: 'run-1', member: 'alice' };
  const tfeed: RecordFeedSnapshot = {
    rows: tableRunRows({ compared: 'typed' }),
    notice: undefined,
  };
  function TableHarness({ selected }: { selected: string }): React.JSX.Element {
    const run = useRunFold(TWATCH, draft, tfeed);
    if (run.selected !== selected) run.setSelected(selected);
    return (
      <StudioWatch
        watch={TWATCH}
        run={run}
        readBack={castleMachinesReadBack()}
        names={TABLE_NAMES}
        onStop={vi.fn()}
      />
    );
  }

  it('selecting a table cell draws the table where the machine is drawn', () => {
    // Positive first: a creature selected draws the machine as before.
    render(<Harness selected="gate-1" />);
    expect(screen.queryByTestId('table-replay')).toBeNull();
    cleanup();
    render(<TableHarness selected="table:mess-hall-table" />);
    expect(screen.getByTestId('table-replay')).toBeTruthy();
    expect(screen.getByTestId('table-replay-view')).toBeTruthy();
    expect(screen.queryByText(/Select a creature on the map/)).toBeNull();
    // Under it, the step lines with who each was told to.
    const steps = screen.getByTestId('table-replay-steps').textContent ?? '';
    expect(steps).toContain('told to');
  });

  it('a click on a step line moves the cursor to just after that record', () => {
    function Seek(): React.JSX.Element {
      const run = useRunFold(TWATCH, draft, tfeed);
      if (run.selected !== 'table:mess-hall-table')
        run.setSelected('table:mess-hall-table');
      if (run.step === null && run.feed.rows.length > 0) run.setStep(3); // the turn's column
      return (
        <StudioWatch
          watch={TWATCH}
          run={run}
          readBack={castleMachinesReadBack()}
          names={TABLE_NAMES}
          onStop={vi.fn()}
        />
      );
    }
    render(<Seek />);
    // The column ends on the spot, told to Bob: that is the table shown.
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as Bob saw it'
    );
    const buttons = within(
      screen.getByTestId('table-replay-steps')
    ).getAllByRole('button');
    fireEvent.click(buttons[0]!); // the turn, told to Alice
    expect(screen.getByTestId('table-replay-as').textContent).toBe(
      'The table as Alice saw it'
    );
    expect(
      within(screen.getByTestId('table-replay-steps'))
        .getAllByRole('button')[0]!
        .getAttribute('aria-current')
    ).toBe('step');
  });
});
