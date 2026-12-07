/* eslint-disable @typescript-eslint/no-explicit-any -- the tests edit the fixtures' JSON freely */
/**
 * WHAT SURVIVES FROM THE OLD RUN VIEW (rpg-project#1583, slice S8): the state a
 * creature is in, marked on its machine; the change of state as a band with
 * words; "spoken to" with the status a line offers; and the rows a routine's
 * lists hold. Tnumbers read-back, the machine words and the record are the real
 * ones of the one-door engine (fixtures/door*.ts).
 */
import type {
  RecordFeedSnapshot,
  RecordRow,
} from '@/components/session/recordFeed';
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import { ReadBackSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoomDraft } from '../world-building/roomDraft';
import { doorMachineWords } from './fixtures/doorMachineWords';
import { doorReadBack, doorReadBackJson } from './fixtures/doorReadBack';
import { DOOR_PARTY, doorRunRows } from './fixtures/doorRun';
import { machineOf } from './machineView';
import { timelineOf } from './runTimeline';
import { machinesRunBy, useRunFold, type WatchedRun } from './runWatch';
import { offeredStatusOf } from './spokenTo';
import { StudioWatch } from './StudioWatch';
import { StudioWatchTimeline } from './StudioWatchTimeline';

afterEach(cleanup);

const GAMBLER_ONE = 'off-duty-gambler-1';
const GAMBLER_TWO = 'off-duty-gambler-2';
const WATCH: WatchedRun = { session: 'run-door', member: DOOR_PARTY };
const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Watch', items: [], groups: [] },
  'room'
);
const real = doorRunRows();
const readBack = doorReadBack();
const names = new Map([
  [GAMBLER_ONE, 'Off-duty gambler'],
  [GAMBLER_TWO, 'Off-duty gambler'],
  [DOOR_PARTY, 'Toolkit Sandbox Fighter'],
]);
const feedOf = (rows: RecordRow[]): RecordFeedSnapshot => ({
  rows,
  notice: undefined,
});
// No state beat and no decision (a decision records the state it left him in).
const withoutState = real.filter(
  (r) => r.beat !== 'state' && r.beat !== 'behavior_decision'
);

function MachineOf({
  selected,
  rows = real,
}: {
  selected: string;
  rows?: RecordRow[];
}): React.JSX.Element {
  const run = useRunFold(WATCH, draft, feedOf(rows));
  if (run.selected !== selected) run.setSelected(selected);
  return (
    <StudioWatch
      watch={WATCH}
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
  withWords = true,
}: {
  rows?: RecordRow[];
  /** The engine's machine words, as served. */
  withWords?: boolean;
}): React.JSX.Element {
  const run = useRunFold(WATCH, draft, feedOf(rows));
  return (
    <StudioWatchTimeline
      watch={WATCH}
      run={run}
      draft={draft}
      names={names}
      readBack={readBack}
      machineWords={withWords ? doorMachineWords() : null}
    />
  );
}

describe('the rows a routine’s lists hold, as the engine says them', () => {
  it('each list of gambler-one has its rows in the engine’s words, keyed by list and place', () => {
    const view = machineOf(readBack, 'gambler-one')!;
    // Positive first: there are rows.
    expect(view.tableRows.length).toBeGreaterThan(0);
    const by = (key: string) => view.tableRows.filter((r) => r.key === key);
    expect(by('drunk-hand')).toHaveLength(1);
    expect(by('drunk-hand')[0]!.index).toBe(0);
    expect(by('drunk-hand')[0]!.sentence).toContain(
      "the bundle `wild-gambler`'s rows"
    );
    expect(by('sober-hand')[0]!.sentence).toContain('steady-gambler');
    expect(by('time')[0]!.sentence).toContain('holds where it stands');
    expect(by('drunk-hand')[0]!.path).toBe(
      'behaviorDefinitions.gambler-one.table.drunk-hand[0]'
    );
  });
});

describe('a line said to a creature: spoken to, and nothing claimed about a status', () => {
  const NAMES = new Map([
    [GAMBLER_ONE, 'Off-duty gambler'],
    [WATCH.member, 'Toolkit Sandbox Fighter'],
  ]);
  const real = doorRunRows();
  function Drawn({
    readBack = doorReadBack(),
  }: {
    readBack?: ReturnType<typeof doorReadBack>;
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
    const json = { key: 'grants', name: 'Grants', sections: [] as any[] };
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
    expect(offeredStatusOf(doorReadBack(), spoke)).toBeNull();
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

describe('the state a creature is in, on its machine and in its row', () => {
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
    const ghost = real
      .filter((r) => r.beat !== 'behavior_decision')
      .map((r) =>
        r.beat === 'state' ? { ...r, fields: { ...r.fields, to: 'ghost' } } : r
      );
    render(<MachineOf selected={GAMBLER_ONE} rows={ghost} />);
    expect(marked()).toEqual([]);
    expect(document.body.textContent).toContain(MISMATCH);
  });

  it('a `state` beat is a band with words: "sober → drunk", and the authored reason on hover', () => {
    render(<TimelineOf />);
    const bands = screen.getAllByTestId('timeline-band');
    // Positive first: a band is drawn.
    expect(bands.length).toBeGreaterThan(0);
    const band = bands.find((b) => b.dataset.change === 'sober → drunk')!;
    expect(band.textContent).toBe('sober → drunk');
    expect(band.getAttribute('title')).toBe('state drunk: he has had a drink');
    // A change no sender's moment moved (a line he was told) says nothing of whom it was about.
    expect(band.getAttribute('title')).not.toContain('about');
    // The other creature's own change is said the same way; every other band says none.
    expect(
      bands.filter((b) => b.dataset.change).map((b) => b.dataset.change)
    ).toEqual(['sober → drunk', 'ready → wary']);
    expect(
      bands
        .find((b) => b.dataset.change === 'ready → wary')!
        .getAttribute('title')
    ).toBe('state wary: he caught a cheat (about Off-duty gambler)');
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
      const run = useRunFold(WATCH, draft, lostFeed(rows));
      if (run.selected !== GAMBLER_ONE) run.setSelected(GAMBLER_ONE);
      return (
        <StudioWatch
          watch={WATCH}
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
    const json = JSON.parse(JSON.stringify(doorReadBackJson));
    const copies: unknown[] = [];
    for (const section of json.sections)
      for (const g of section.groups ?? [])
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
    const json = JSON.parse(JSON.stringify(doorReadBackJson));
    // A copy of gambler-one's routine under another id: the same state names.
    for (const section of json.sections) {
      const g = (section.groups ?? []).find(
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
});

describe('the timeline says a sender’s picks as a count, and lists the step’s landings', () => {
  const cellsOfRow = (id: string) =>
    [...document.querySelectorAll('[data-testid=timeline-cell]')].filter(
      (c) => (c as HTMLElement).dataset.member === id
    ) as HTMLElement[];
  const cellWith = (id: string, text: string) =>
    cellsOfRow(id).find((c) => c.textContent!.trim() === text)!;
  const panel = () => screen.queryByTestId('timeline-landings');
  const lines = () =>
    [...screen.getAllByTestId('timeline-landing')] as HTMLElement[];
  const says = (li: HTMLElement) =>
    li.querySelector('.es-timeline-landing-says')!.textContent;

  it('a pick cell is one short line, the count; the hover is short too: how many, and the first', () => {
    render(<TimelineOf />);
    // Positive first: gambler-one has pick cells, and a cell with none has no pick element.
    const sober = cellWith(GAMBLER_ONE, '4 picks');
    const drunk = cellWith(GAMBLER_ONE, '7 picks');
    expect(sober.querySelector('[data-testid=timeline-pick]')).toBeTruthy();
    expect(
      cellsOfRow(GAMBLER_ONE).some(
        (c) => !c.querySelector('[data-testid=timeline-pick]')
      )
    ).toBe(true);
    const hover = drunk.getAttribute('aria-label')!;
    expect(hover).toContain(
      '8 landings, the first: dealt a hand (the table): no answer (no_step_picked): state drunk does not listen for dealt'
    );
    // Not the rest: no second landing's words, nothing numbers read.
    expect(hover).not.toContain('turns the worst die');
    expect(hover).not.toContain('numbers read');
  });

  it('selecting a pick cell lists that step’s landings for that creature, in record order, one per line; the cell is marked', () => {
    render(<TimelineOf />);
    // Positive first: nothing is listed until a cell is selected, and no cell is marked.
    expect(panel()).toBeNull();
    expect(document.querySelector('[aria-selected=true]')).toBeNull();
    const drunk = cellWith(GAMBLER_ONE, '7 picks');
    fireEvent.click(drunk);
    expect(panel()).toBeTruthy();
    expect(drunk.getAttribute('aria-selected')).toBe('true');
    expect(drunk.className).toContain('es-timeline-cell-selected');
    expect(panel()!.querySelector('h4')!.textContent).toMatch(/: 8 landings$/);
    const got = lines();
    expect(got).toHaveLength(8);
    // The sentence of each pick, exactly as the hover used to say it.
    expect(says(got[1]!)).toBe(
      'sees the roll (the table): picked row 2 of wild-gambler: turns the worst die; when: showing.3 at most 0 and turns_left at least 1'
    );
    // The quieter second line: what numbers read, the rows held or not, the draw.
    const detail = got[1]!.querySelector('.es-timeline-landing-detail')!;
    expect(detail.textContent).toContain('numbers read: ');
    expect(detail.textContent).toContain('showing.3 0');
    expect(detail.textContent).toContain(
      'row 1: not held; row 2: held, loaded 100'
    );
    expect(detail.textContent).toMatch(/the die drew \d+ of 100/);
    // Record order: the rows he picked, in the order the record wrote the picks.
    const order = real
      .filter(
        (r) =>
          r.beat === 'answered' &&
          (r.fields as Record<string, unknown>).state === 'drunk' &&
          (r.fields as Record<string, unknown>).list === 'drunk-hand'
      )
      .map(
        (r) =>
          `row ${Number(((r.fields as Record<string, unknown>).path as number[])[1]) + 1}`
      );
    expect(order.length).toBe(7);
    expect(
      got
        .filter((li) => li.dataset.kind === 'pick')
        .map((li) => /picked (row \d+)/.exec(says(li)!)![1])
    ).toEqual(order);
  });

  it('a landing no one answered is a line of the same list, in its place, with the result word and the engine’s reason', () => {
    render(<TimelineOf />);
    fireEvent.click(cellWith(GAMBLER_ONE, '7 picks'));
    const got = lines();
    // Positive first: there are picks in the list.
    expect(got.some((li) => li.dataset.kind === 'pick')).toBe(true);
    const none = got.filter((li) => li.dataset.kind === 'no-answer');
    expect(none).toHaveLength(1);
    expect(none[0]!.dataset.result).toBe('no_step_picked');
    expect(says(none[0]!)).toBe(
      'dealt a hand (the table): no answer (no_step_picked): state drunk does not listen for dealt'
    );
    // In its place: it is where the record wrote it, ahead of the rolls.
    expect(got.indexOf(none[0]!)).toBe(0);
    // And it has no second line.
    expect(none[0]!.querySelector('.es-timeline-landing-detail')).toBeNull();
  });

  it('the list is that creature’s and that step’s alone', () => {
    render(<TimelineOf />);
    // Another step of the same creature: the sober hand's two picks, none of the drunk hand's.
    fireEvent.click(cellWith(GAMBLER_ONE, '4 picks'));
    expect(
      lines()
        .map((li) => says(li)!)
        .join(' ')
    ).toContain('steady-gambler');
    expect(
      lines()
        .map((li) => says(li)!)
        .join(' ')
    ).not.toContain('wild-gambler');
    // Another creature, at his own step: only his.
    fireEvent.click(
      cellsOfRow(GAMBLER_TWO).find((c) =>
        /picks?$/.test(c.textContent!.trim())
      )!
    );
    const two = lines().map((li) => says(li)!);
    expect(two.length).toBeGreaterThan(0);
    expect(two.join(' ')).toContain('keep-hand');
    expect(two.join(' ')).not.toContain('wild-gambler');
    expect(two.join(' ')).not.toContain('steady-gambler');
  });

  it('the catch says whom it was about, as the landing serves it, on the band; another member’s landing does not', () => {
    render(<TimelineOf />);
    const wary = screen
      .getAllByTestId('timeline-band')
      .find((x) => x.dataset.change === 'ready → wary')!;
    expect(wary.getAttribute('title')).toBe(
      'state wary: he caught a cheat (about Off-duty gambler)'
    );
    // Not served for that beat: the same record with the stepped landing's `about` taken away.
    cleanup();
    const noAbout = real.map((r) =>
      r.beat === 'behavior_decision' &&
      (r.fields as { landing?: { result?: string } }).landing?.result ===
        'stepped'
        ? {
            ...r,
            fields: {
              ...r.fields,
              landing: {
                ...(r.fields as { landing: object }).landing,
                about: '',
              },
            },
          }
        : r
    );
    render(<TimelineOf rows={noAbout} />);
    const bandTitle = () =>
      screen
        .getAllByTestId('timeline-band')
        .find((x) => x.dataset.change === 'ready → wary')!
        .getAttribute('title');
    expect(bandTitle()).toBe('state wary: he caught a cheat');
    // A stepped landing of ANOTHER member (the same states) is not his.
    cleanup();
    render(
      <TimelineOf
        rows={real.map((r) =>
          r.beat === 'behavior_decision' &&
          (r.fields as { landing?: { result?: string } }).landing?.result ===
            'stepped'
            ? { ...r, fields: { ...r.fields, member: GAMBLER_ONE } }
            : r
        )}
      />
    );
    expect(bandTitle()).toBe('state wary: he caught a cheat');
    expect(
      screen
        .getAllByTestId('timeline-band')
        .find((x) => x.dataset.change === 'ready → wary')!
        .getAttribute('title')
    ).toBe('state wary: he caught a cheat');
  });

  it('the list is an ordered list, numbered, and is brought into view when it opens', () => {
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    try {
      render(<TimelineOf />);
      expect(scrolled).not.toHaveBeenCalled();
      fireEvent.click(cellWith(GAMBLER_ONE, '7 picks'));
      const list = panel()!.querySelector('ol')!;
      expect(list.tagName).toBe('OL');
      expect(list.querySelectorAll(':scope > li')).toHaveLength(8);
      // It takes the keyboard, so a long list can be scrolled by key.
      expect(panel()!.getAttribute('tabindex')).toBe('0');
      // The panel is brought into view, then the selected cell (it wins).
      expect(scrolled).toHaveBeenCalledTimes(2);
      expect(scrolled.mock.contexts.at(-1)).toBe(
        cellWith(GAMBLER_ONE, '7 picks')
      );
      // The same selection again does not move the page.
      fireEvent.click(cellWith(GAMBLER_ONE, '7 picks'));
      expect(scrolled).toHaveBeenCalledTimes(2);
      // Another creature's step opens another list, and is brought into view.
      fireEvent.click(
        cellsOfRow(GAMBLER_TWO).find((c) =>
          /picks?$/.test(c.textContent!.trim())
        )!
      );
      expect(scrolled).toHaveBeenCalledTimes(4);
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('Enter on a focused cell selects it as a click does', () => {
    render(<TimelineOf />);
    const drunk = cellWith(GAMBLER_ONE, '7 picks');
    expect(drunk.tagName).toBe('BUTTON');
    drunk.focus();
    expect(panel()).toBeNull();
    fireEvent.keyDown(drunk, { key: 'Enter' });
    expect(panel()).toBeTruthy();
    expect(lines()).toHaveLength(8);
  });

  it('a step of no-answers alone reads "no answer", and its list is that landing as served', () => {
    const noAnswer = (d: RecordRow) =>
      (d.fields as { landing?: { result?: string } }).landing?.result ===
        'no_step_picked' && d.fields?.member === GAMBLER_ONE;
    const decision = real.find(
      (r) => r.beat === 'behavior_decision' && noAnswer(r)
    )!;
    render(
      <TimelineOf
        rows={[
          ...real.filter((r) => r.beat === 'joined' || r.beat === 'joined_at'),
          decision,
        ]}
      />
    );
    const cell = screen
      .getByTestId('timeline-no-answer')
      .closest('[data-testid=timeline-cell]') as HTMLElement;
    expect(cell.textContent!.trim()).toBe('no answer');
    expect(screen.getByTestId('timeline-no-answer').dataset.result).toBe(
      'no_step_picked'
    );
    fireEvent.click(cell);
    expect(lines()).toHaveLength(1);
    expect(lines()[0]!.dataset.kind).toBe('no-answer');
  });

  it('the pick is said from the answered beat ALONE: without any decision beat the picks are the same', () => {
    const noDecisions = real.filter((r) => r.beat !== 'behavior_decision');
    const picks = (rows: RecordRow[]) =>
      timelineOf(
        {
          creatures: [
            { id: GAMBLER_ONE, cell: { q: -1, r: 0 } },
            { id: GAMBLER_TWO, cell: { q: 1, r: 0 } },
          ],
          partyStart: { q: 0, r: 0 },
          self: DOOR_PARTY,
        },
        rows,
        names,
        readBack,
        doorMachineWords()
      )
        .rows.find((r) => r.id === GAMBLER_ONE)!
        .cells.flatMap((c) =>
          (c.did?.landings ?? []).filter((l) => l.kind === 'pick')
        );
    expect(picks(real).length).toBeGreaterThan(0);
    expect(picks(noDecisions)).toEqual(picks(real));
  });

  it('a moment his state does not listen for, and an answered landing, are not lines', () => {
    render(<TimelineOf />);
    fireEvent.click(cellWith(GAMBLER_ONE, '7 picks'));
    const all = lines()
      .map((li) => says(li)!)
      .join(' ');
    // Positive first: the run holds such landings (each is a decision beat).
    expect(
      real.some(
        (r) =>
          r.beat === 'behavior_decision' &&
          JSON.stringify(r.fields).includes('does not listen for table-turn')
      )
    ).toBe(true);
    expect(all).not.toContain('does not listen for table-turn');
    expect(all).not.toContain('no answer (answered)');
  });

  it('an answered beat without the new fields (the hold row) is not a pick', () => {
    const hold = real.filter(
      (r) =>
        r.beat === 'answered' && !(r.fields as Record<string, unknown>).sender
    );
    expect(hold).toHaveLength(1);
    const run = timelineOf(
      {
        creatures: [{ id: GAMBLER_ONE, cell: { q: -1, r: 0 } }],
        partyStart: { q: 0, r: 0 },
        self: DOOR_PARTY,
      },
      [
        ...real.filter((r) => r.beat === 'joined' || r.beat === 'joined_at'),
        ...hold,
      ],
      names,
      readBack,
      doorMachineWords()
    );
    const cells = run.rows.find((r) => r.id === GAMBLER_ONE)!.cells;
    expect(cells.flatMap((c) => (c.did ? [c.did] : [])).length).toBeGreaterThan(
      0
    );
    expect(cells.every((c) => !c.did?.pick && !c.did?.landings)).toBe(true);
  });

  it('with no machine words the moment is the engine’s id, and no "(the table)" is made up', () => {
    render(<TimelineOf withWords={false} />);
    fireEvent.click(cellWith(GAMBLER_ONE, '7 picks'));
    const all = lines().map((li) => says(li)!);
    expect(all.some((l) => l.startsWith('rolled: picked row'))).toBe(true);
    expect(all.join(' ')).not.toContain('(the table)');
  });
});

describe('the run view reads no word of the old table', () => {
  it('no game-way, play or plays-from reader is left in the studio', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const dir = `${process.cwd()}/src/concepts/encounter-studio/`;
    const files = readdirSync(dir).filter(
      (f) =>
        /\.(ts|tsx)$/.test(f) &&
        !/\.test\./.test(f) &&
        !f.startsWith('fixtures')
    );
    // Positive first: it does read the studio's files.
    expect(files).toContain('answeredRow.ts');
    const hits = files.filter((f) =>
      /game-?way|'play'|\bplays from\b/.test(readFileSync(dir + f, 'utf8'))
    );
    expect(hits).toEqual([]);
  });
});
