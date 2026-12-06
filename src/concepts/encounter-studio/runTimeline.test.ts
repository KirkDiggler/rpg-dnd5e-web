/**
 * WATCH A RUN S4's fold (rpg-project#1011): per member, per step, the
 * machine state in force and what it did, from hand-built beats in the
 * toolkit's wire shape: `state` (machine.go {member, from, to, reason}),
 * `answered` (answer.go answeredBeatBody: creature, key, word, selector,
 * target), `behavior_decision` with an inline `selection`
 * (behavior_trace.go), `behavior_work` (status, reason, work{instance,
 * key, kind}), `speech` (speaker, words, utterance), `moved`.
 */
import type { RecordRow } from '@/components/session/recordFeed';
import { create } from '@bufbuild/protobuf';
import {
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { GameTableSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { describe, expect, it } from 'vitest';
import {
  instanceOfKey,
  sameKind,
  shownTimelineRows,
  stateColour,
  stateSegments,
  tableKeyOf,
  timelineOf,
} from './runTimeline';
import type { RunStart } from './runView';
import {
  ALICE,
  BOB,
  NAMES as TABLE_NAMES,
  tableRow,
  tableRunRows,
} from './tableRun.test-fixtures';

let next = 0;
const row = (
  act: string,
  beat: string,
  fields: Record<string, unknown>
): RecordRow => ({
  id: `T${String(next++).padStart(6, '0')}`,
  at: 1n,
  act,
  beat,
  fields: { beat, ...fields },
});

const start: RunStart = {
  creatures: [
    { id: 'gate-1', cell: { q: 4, r: 0 } },
    { id: 'west', cell: { q: 8, r: 0 } },
    { id: 'quiet', cell: { q: 9, r: 2 } },
  ],
  partyStart: { q: 0, r: 0 },
  self: 'hero',
};

const answered = (
  creature: string,
  word: string,
  selector: string,
  key: string,
  act: string
) =>
  row(act, 'answered', {
    creature,
    word,
    selector,
    key,
    target: '',
    say: '',
    entry: 0,
    path: [0],
  });

const heroMoves = (act: string, x: number) =>
  row(act, 'moved', { member: 'hero', position: { x, y: 0 } });

/** Step 0 (the start), then three party moves. */
const rows: RecordRow[] = [
  row('', 'joined', { member: 'hero', kind: 'player' }),
  // step 1
  heroMoves('move:1', 1),
  answered('west', 'toward', 'path', 'behavior/6:patrol/item/0/move', 'time:1'),
  row('move:w1', 'behavior_work', {
    member: 'west',
    status: 'selected',
    reason: '',
    work: { instance: 'patrol', key: 'item/0/move', kind: 'arrival' },
  }),
  row('move:w1', 'moved', { member: 'west', position: { x: 7, y: 0 } }),
  row('move:w1', 'behavior_work', {
    member: 'west',
    status: 'completed',
    reason: '',
    work: { instance: 'patrol', key: 'item/0/move', kind: 'arrival' },
  }),
  row('time:2', 'behavior_decision', {
    member: 'gate-1',
    operation: 'decide',
    on: 'time',
    pick_record: '',
    outcomes: [{ id: 'post', before: 'posted', after: 'posted' }],
    selection: {
      beat: 'answered',
      creature: 'gate-1',
      word: 'hold',
      selector: '',
      key: 'time',
    },
  }),
  // step 2
  heroMoves('move:2', 2),
  row('move:2', 'state', {
    member: 'gate-1',
    from: 'posted',
    to: 'alert',
    reason: 'heard a step',
  }),
  answered(
    'west',
    'toward',
    'noise',
    'behavior/6:patrol/investigate',
    'time:3'
  ),
  row('time:4', 'speech', {
    utterance: 'u1',
    speaker: 'gate-1',
    words: 'Who goes there?',
    loudness: 'shout',
  }),
  // step 3
  heroMoves('move:3', 3),
  row('move:3', 'state', {
    member: 'gate-1',
    from: 'alert',
    to: 'posted',
    reason: 'nothing found',
  }),
  answered('west', 'toward', 'path', 'behavior/6:patrol/item/1/move', 'time:5'),
];

const timeline = timelineOf(start, rows);
const rowOf = (id: string) => timeline.rows.find((r) => r.id === id)!;

describe('timelineOf', () => {
  it('reads each step’s state from the state beats', () => {
    const gate = rowOf('gate-1');
    expect(gate.cells.map((c) => c.state)).toEqual([
      undefined,
      'posted',
      'alert',
      'posted',
    ]);
    expect(gate.cells[2]!.stateChanged).toBe(true);
    expect(gate.cells[3]!.stateChanged).toBe(true);
    expect(gate.changed).toBe(true);
  });

  it('bands follow the state runs', () => {
    expect(stateSegments(rowOf('gate-1').cells)).toEqual([
      { state: undefined, from: 0, length: 1 },
      { state: 'posted', from: 1, length: 1 },
      {
        state: 'alert',
        from: 2,
        length: 1,
        // A band that began at a `state` beat says the change it began with.
        change: { from: 'posted', to: 'alert', reason: 'heard a step' },
      },
      {
        state: 'posted',
        from: 3,
        length: 1,
        change: { from: 'alert', to: 'posted', reason: 'nothing found' },
      },
    ]);
  });

  it('says what a creature did from its picks, in the record’s words', () => {
    const west = rowOf('west');
    const [, one, two, three] = west.cells;
    expect(one!.did?.kind).toBe('toward path (patrol)');
    expect(one!.did?.mark).toBe('toward path');
    expect(one!.did?.text).toContain('entry [0]');
    expect(one!.did?.text).toContain('row patrol/item/0/move');
    expect(one!.did?.text).toContain('work completed');
    expect(two!.did?.kind).toBe('toward noise (patrol)');
    expect(two!.didChanged).toBe(true);
    expect(three!.did?.kind).toBe('toward path (patrol)');
    expect(three!.didChanged).toBe(true);
    expect(west.changed).toBe(true);
  });

  it('reads an inline selection and a spoken line', () => {
    const gate = rowOf('gate-1');
    expect(gate.cells[1]!.did?.kind).toBe('hold');
    expect(gate.cells[2]!.did?.kind).toBe('say');
    expect(gate.cells[2]!.did?.text).toContain('said “Who goes there?”');
  });

  it('carries a quiet creature’s state forward and shows no did', () => {
    const quiet = rowOf('quiet');
    expect(quiet.cells.every((c) => c.did === undefined)).toBe(true);
    expect(quiet.changed).toBe(false);
  });

  it('a state with no new beat stays in force across steps', () => {
    const more = timelineOf(start, [...rows, heroMoves('move:9', 4)]);
    const gate = more.rows.find((r) => r.id === 'gate-1')!;
    const last = gate.cells[gate.cells.length - 1]!;
    expect(last.state).toBe('posted');
    expect(last.stateChanged).toBe(false);
    expect(last.did).toBeUndefined();
  });

  it('a party member’s own line is its verb, not a second kind', () => {
    const spoke = timelineOf(start, [
      row('speak:1', 'spoke', { member: 'hero' }),
      row('speak:1', 'speech', {
        utterance: 'u9',
        speaker: 'hero',
        words: 'Hello',
        loudness: 'speak',
      }),
    ]);
    const did = spoke.rows.find((r) => r.id === 'hero')!.cells[1]!.did!;
    expect(did.mark).toBe('speak');
    expect(did.text).toContain('said “Hello”');
  });

  it('the party acts are its own did, and party rows come first', () => {
    expect(timeline.rows[0]!.id).toBe('hero');
    expect(rowOf('hero').cells[1]!.did?.kind).toBe('move');
  });

  it('covers only the steps still in the record once early rows age out', () => {
    const cut = rows.slice(rows.findIndex((r) => r.act === 'move:2'));
    const aged = timelineOf(start, cut);
    expect(aged.steps.map((s) => s.act)).toEqual(['', 'move:2', 'move:3']);
    const gate = aged.rows.find((r) => r.id === 'gate-1')!;
    expect(gate.cells[1]!.state).toBe('alert');
  });
});

describe('a repeated hold (review on rpg-dnd5e-web#1456)', () => {
  it('a suppressed repeat hold, inline and unqualified, is the same hold', () => {
    // The toolkit writes the inline selection from the pick before
    // `appendPickBeat` qualifies its own copy (behavior_trace.go:112,
    // clocks.go:817-819): `time` beside the answered `behavior/4:duty/time`.
    const run = timelineOf(start, [
      heroMoves('move:h1', 1),
      answered('quiet', 'hold', '', 'behavior/4:duty/time', 'time:h1'),
      heroMoves('move:h2', 2),
      row('time:h2', 'behavior_decision', {
        member: 'quiet',
        operation: 'decide',
        on: 'time',
        pick_record: '',
        outcomes: [{ id: 'duty', before: 'ready', after: 'ready' }],
        selection: {
          beat: 'answered',
          creature: 'quiet',
          word: 'hold',
          selector: '',
          key: 'time',
        },
      }),
    ]);
    const quiet = run.rows.find((r) => r.id === 'quiet')!;
    expect(quiet.cells[2]!.did?.mark).toBe('hold');
    expect(quiet.cells[2]!.didChanged).toBe(false);
    expect(quiet.changed).toBe(false);
  });

  it('a NEW trace (rpg-project#1001 item 11) names the inline pick qualified: the same hold, and another role is another kind', () => {
    // rpg-toolkit origin/main: `behavior_decision.selection.key` is the
    // role-qualified key the `answered` beat carries.
    const repeat = (role: string) =>
      timelineOf(start, [
        heroMoves('move:h1', 1),
        answered('quiet', 'hold', '', 'behavior/4:duty/time', 'time:h1'),
        heroMoves('move:h2', 2),
        row('time:h2', 'behavior_decision', {
          member: 'quiet',
          operation: 'decide',
          on: 'time',
          pick_record: '',
          outcomes: [{ id: role, before: 'ready', after: 'ready' }],
          selection: {
            beat: 'answered',
            creature: 'quiet',
            word: 'hold',
            selector: '',
            key: `behavior/${role.length}:${role}/time`,
          },
        }),
      ]).rows.find((r) => r.id === 'quiet')!;
    const same = repeat('duty');
    expect(same.cells[2]!.did?.kind).toBe('hold (duty)');
    expect(same.cells[2]!.didChanged).toBe(false);
    const other = repeat('watch');
    expect(other.cells[2]!.did?.kind).toBe('hold (watch)');
    expect(other.cells[2]!.didChanged).toBe(true);
  });

  it('compares roles only where both sides carry one', () => {
    expect(sameKind('hold (duty)', 'hold')).toBe(true);
    expect(sameKind('toward at (duty)', 'toward at (investigate)')).toBe(false);
    expect(sameKind('toward path', 'toward sound')).toBe(false);
  });
});

describe('shownTimelineRows', () => {
  it('keeps the selected creature’s row though it never changed', () => {
    const ids = shownTimelineRows(timeline, true, 'quiet').map((r) => r.id);
    expect(ids).toContain('quiet');
  });

  it('only creatures that changed hides the quiet ones, never the party', () => {
    const ids = shownTimelineRows(timeline, true).map((r) => r.id);
    expect(ids).toContain('hero');
    expect(ids).toContain('gate-1');
    expect(ids).toContain('west');
    expect(ids).not.toContain('quiet');
    expect(shownTimelineRows(timeline, false).map((r) => r.id)).toContain(
      'quiet'
    );
  });
});

describe('helpers', () => {
  it('reads a behavior-qualified key as its instance and key', () => {
    expect(tableKeyOf('behavior/4:duty/item/0/move')).toBe('duty/item/0/move');
    expect(tableKeyOf('time')).toBe('time');
    expect(instanceOfKey('behavior/4:duty/item/0/move')).toBe('duty');
    expect(instanceOfKey('time')).toBe('');
  });
  it('tells two roles’ rows apart when word and selector match', () => {
    const run = timelineOf(start, [
      row('move:a', 'moved', { member: 'hero', position: { x: 1, y: 0 } }),
      answered('west', 'toward', 'at', 'behavior/4:duty/item/0/move', 'time:a'),
      row('move:b', 'moved', { member: 'hero', position: { x: 2, y: 0 } }),
      answered(
        'west',
        'toward',
        'at',
        'behavior/11:investigate/look',
        'time:b'
      ),
    ]);
    const west = run.rows.find((r) => r.id === 'west')!;
    expect(west.cells[2]!.didChanged).toBe(true);
  });
  it('gives one state one colour', () => {
    expect(stateColour('alert')).toBe(stateColour('alert'));
  });
});

describe('timelineOf, a game table (rpg-project#1529)', () => {
  const tableStart: RunStart = {
    creatures: [],
    partyStart: { q: 0, r: 0 },
    self: ALICE,
  };

  it('a table gets its own row with a cell where it changed', () => {
    const timeline = timelineOf(tableStart, tableRunRows(), TABLE_NAMES);
    // Positive first: the party's rows are there as before.
    expect(
      timeline.rows
        .filter((r) => r.party)
        .map((r) => r.id)
        .sort()
    ).toEqual([ALICE, BOB]);
    const table = timeline.rows.find((r) => r.id === 'table:mess-hall-table')!;
    expect(table.table).toEqual({
      id: 'mess-hall-table',
      name: 'The mess hall table',
    });
    expect(table.party).toBe(false);
    // One cell per step; a table step lands in the step whose act holds it.
    expect(table.cells).toHaveLength(timeline.steps.length);
    expect(table.cells[0]!.did).toBeUndefined(); // the start: no table step yet
    expect(table.cells.filter((c) => c.did).length).toBe(
      timeline.steps.length - 1
    );
  });

  it('a table cell’s text is its steps’ sentences, and its mark says dice or coins', () => {
    const timeline = timelineOf(tableStart, tableRunRows(), TABLE_NAMES);
    const table = timeline.rows.find((r) => r.table)!;
    const turn = table.cells.find((c) =>
      c.did?.text.includes('Alice turns a 6 to a 1')
    )!;
    expect(turn.did!.text).toContain('Sleight of Hand 12');
    expect(turn.did!.mark).toContain('⚄');
    // The compare is untyped by this server: the cell says that, not "save again".
    expect(turn.did!.text).toContain('this server has not typed it yet');
    expect(turn.did!.text).not.toContain('save the run again');
    const watched = table.cells.find((c) =>
      c.did?.text.includes('Bob watches the table')
    )!;
    expect(watched.did!.text).toContain('Perception 21');
  });

  it('a file with no typed steps says to save again in every cell, never blank', () => {
    const timeline = timelineOf(
      tableStart,
      tableRunRows({ typed: false }),
      TABLE_NAMES
    );
    const table = timeline.rows.find((r) => r.table)!;
    const said = table.cells.filter((c) => c.did);
    expect(said.length).toBeGreaterThan(0);
    for (const cell of said) {
      expect(cell.did!.text).toContain('save the run again');
      expect(cell.did!.text).not.toBe('');
    }
    // The row is named from the raw row's own table id.
    expect(table.id).toBe('table:mess-hall-table');
  });

  it('a compare the server did not type says so, a file that predates typed steps says to save again', () => {
    const cellsOf = (rows: ReturnType<typeof tableRunRows>) =>
      timelineOf(tableStart, rows, TABLE_NAMES)
        .rows.find((r) => r.table)!
        .cells.map((c) => c.did?.text ?? '')
        .join(' | ');
    const typedRun = cellsOf(tableRunRows({ compared: 'untyped' }));
    expect(typedRun).toContain(
      'The compare is in the record only, and this server has not typed it yet.'
    );
    expect(typedRun).not.toContain('save the run again');
    const oldFile = cellsOf(tableRunRows({ typed: false }));
    expect(oldFile).toContain('save the run again');
    expect(oldFile).not.toContain('has not typed it yet');
  });

  it('twins in a step are told apart by id in the cell, and a unique name stays plain', () => {
    const twinNames = new Map([
      [ALICE, 'Alice'],
      [BOB, 'Gambler'],
      ['guard-1', 'Gambler'],
    ]);
    const cell = (names: ReadonlyMap<string, string>) =>
      timelineOf(tableStart, tableRunRows({ compared: 'typed' }), names)
        .rows.find((r) => r.table)!
        .cells.map((c) => c.did?.text ?? '')
        .join(' | ');
    // Positive first: with distinct names nothing is added.
    expect(cell(TABLE_NAMES)).not.toContain('(bob)');
    const twins = cell(twinNames);
    expect(twins).toContain('Gambler (bob)');
    expect(twins).toContain('Gambler (guard-1)');
    expect(twins).not.toContain('Alice (');
  });

  it('a table cell says who did what at cell width: actor, act, more, private', () => {
    const timeline = timelineOf(
      tableStart,
      tableRunRows({ compared: 'typed' }),
      TABLE_NAMES
    );
    const table = timeline.rows.find((r) => r.table)!;
    const words = table.cells.map((c) => c.did?.table);
    expect(words[0]).toBeUndefined(); // the table did not change: no words
    expect(words[1]).toMatchObject({
      actor: 'Bob',
      act: 'watches',
      more: 0,
      private: true,
    });
    expect(words[2]).toMatchObject({
      actor: 'Alice',
      act: 'rolls',
      more: 1,
      private: true,
    });
    expect(words[3]).toMatchObject({
      actor: 'Alice',
      act: 'turns a die',
      more: 2,
      private: true,
    });
    expect(words[4]).toMatchObject({
      actor: 'Alice',
      act: 'shows',
      more: 0,
      private: false,
    });
    expect(words[4]!.actorFull).toBe('Alice');
  });

  it('a long name is shortened to its first word', () => {
    const names = new Map([
      [ALICE, 'Toolkit Sandbox Fighter'],
      [BOB, 'Bob'],
    ]);
    const timeline = timelineOf(tableStart, tableRunRows(), names);
    const rolls = timeline.rows.find((r) => r.table)!.cells[2]!.did!.table!;
    expect(rolls.actor).toBe('Toolkit');
    expect(rolls.actorFull).toBe('Toolkit Sandbox Fighter');
  });

  it('an untyped step is never an empty cell: it says to save again', () => {
    const timeline = timelineOf(
      tableStart,
      tableRunRows({ typed: false }),
      TABLE_NAMES
    );
    const said = timeline.rows.find((r) => r.table)!.cells.filter((c) => c.did);
    expect(said.length).toBeGreaterThan(0);
    for (const cell of said) expect(cell.did!.table!.act).toBe('save again');
  });

  describe('two actors that shorten to the same word', () => {
    const G1 = 'off-duty-gambler-1';
    const G2 = 'off-duty-gambler-2';
    const twinTableOf = (g1: string, g2: string) =>
      create(GameTableSchema, {
        id: 'mess-hall-table',
        name: 'The mess hall table',
        stakeCopper: 20,
        seats: [
          { memberId: ALICE, guard: false, purseCopper: 0, sittingOut: false },
          { memberId: g1, guard: true, purseCopper: 300, sittingOut: false },
          { memberId: g2, guard: true, purseCopper: 300, sittingOut: false },
        ],
      });
    // Each column opens on a row naming the party member, then a guard steps.
    const rowsFor = (g1 = G1, g2 = G2): RecordRow[] => {
      const twinTable = twinTableOf(g1, g2);
      const guardStep = (seat: string) =>
        create(TableStepActSchema, {
          tableId: 'mess-hall-table',
          kind: TableStepKind.ROLLED,
          seatMemberId: seat,
          faces: [3],
          table: twinTable,
        });
      return [
        ...tableRunRows().slice(0, 2),
        {
          id: '0100',
          at: 1n,
          act: 'table_move:7',
          beat: 'moved',
          fields: { beat: 'moved', member: ALICE, position: { x: 0, y: 0 } },
        },
        tableRow(
          '0101',
          'table_move:7',
          g1,
          'rolled',
          [ALICE, g1, g2],
          guardStep(g1)
        ),
        {
          id: '0102',
          at: 1n,
          act: 'table_move:8',
          beat: 'moved',
          fields: { beat: 'moved', member: ALICE, position: { x: 0, y: 0 } },
        },
        tableRow(
          '0103',
          'table_move:8',
          g2,
          'rolled',
          [ALICE, g1, g2],
          guardStep(g2)
        ),
      ];
    };
    const twins = new Map([
      [ALICE, 'Alice'],
      [G1, 'Off-duty gambler'],
      [G2, 'Off-duty gambler'],
    ]);
    const cellsOf = (names: ReadonlyMap<string, string>, g1 = G1, g2 = G2) =>
      timelineOf(tableStart, rowsFor(g1, g2), names)
        .rows.find((r) => r.table)!
        .cells.filter(
          (c) => c.did?.table?.actorId === g1 || c.did?.table?.actorId === g2
        )
        .map((c) => c.did!.table!);

    it('two guards of one name headline two columns and read differently, the same along the row', () => {
      // Positive first: with distinct names each reads by its own word.
      const distinct = cellsOf(
        new Map([
          [ALICE, 'Alice'],
          [G1, 'Gus'],
          [G2, 'Gwen'],
        ])
      );
      expect(distinct.map((w) => w.actor)).toEqual(['Gus', 'Gwen']);
      const shown = cellsOf(twins);
      expect(shown.map((w) => w.actor)).toEqual(['Off-duty 1', 'Off-duty 2']);
    });

    it('the hover names each with its id, and a unique name is unchanged', () => {
      const shown = cellsOf(twins);
      expect(shown.map((w) => w.actorFull)).toEqual([
        'Off-duty gambler (off-duty-gambler-1)',
        'Off-duty gambler (off-duty-gambler-2)',
      ]);
      const alice = timelineOf(tableStart, tableRunRows(), TABLE_NAMES)
        .rows.find((r) => r.table)!
        .cells.find((c) => c.did?.table?.actorId === ALICE)!.did!.table!;
      expect(alice.actor).toBe('Alice');
      expect(alice.actorFull).toBe('Alice');
    });

    it('an unnamed member shows its id once on the hover, numbered or not', () => {
      // Positive first: named twins carry the name and the id.
      expect(cellsOf(twins)[0].actorFull).toBe(
        'Off-duty gambler (off-duty-gambler-1)'
      );
      // Two unnamed members whose ids end alike: the cell is numbered, and
      // the hover (the id is its name) does not say the id twice.
      const a = 'char_a1-guard1';
      const b = 'char_b2-guard1';
      const unnamed = cellsOf(new Map([[ALICE, 'Alice']]), a, b);
      expect(unnamed.map((w) => w.actor)).toEqual(['…uard1 1', '…uard1 2']);
      expect(unnamed.map((w) => w.actorFull)).toEqual([a, b]);
    });

    it('when a twin’s step does not seat the other twin, cell and hover still agree', () => {
      const soloTable = (guard: string) =>
        create(GameTableSchema, {
          id: 'mess-hall-table',
          name: 'The mess hall table',
          stakeCopper: 20,
          seats: [
            {
              memberId: ALICE,
              guard: false,
              purseCopper: 0,
              sittingOut: false,
            },
            {
              memberId: guard,
              guard: true,
              purseCopper: 300,
              sittingOut: false,
            },
          ],
        });
      const solo = (guard: string) =>
        create(TableStepActSchema, {
          tableId: 'mess-hall-table',
          kind: TableStepKind.ROLLED,
          seatMemberId: guard,
          faces: [3],
          table: soloTable(guard),
        });
      const act = (n: number, id: string) => ({
        id,
        at: 1n,
        act: `table_move:${n}`,
        beat: 'moved',
        fields: { beat: 'moved', member: ALICE, position: { x: 0, y: 0 } },
      });
      const rows: RecordRow[] = [
        ...tableRunRows().slice(0, 2),
        act(7, '0100'),
        tableRow('0101', 'table_move:7', G1, 'rolled', [ALICE, G1], solo(G1)),
        act(8, '0102'),
        tableRow('0103', 'table_move:8', G2, 'rolled', [ALICE, G2], solo(G2)),
      ];
      const shown = timelineOf(tableStart, rows, twins)
        .rows.find((r) => r.table)!
        .cells.filter(
          (c) => c.did?.table?.actorId === G1 || c.did?.table?.actorId === G2
        )
        .map((c) => c.did!.table!);
      expect(shown.map((w) => w.actor)).toEqual(['Off-duty 1', 'Off-duty 2']);
      expect(shown.map((w) => w.actorFull)).toEqual([
        'Off-duty gambler (off-duty-gambler-1)',
        'Off-duty gambler (off-duty-gambler-2)',
      ]);
      // A unique name's hover stays plain.
      const alice = timelineOf(tableStart, tableRunRows(), TABLE_NAMES)
        .rows.find((r) => r.table)!
        .cells.find((c) => c.did?.table?.actorId === ALICE)!.did!.table!;
      expect(alice.actorFull).toBe('Alice');
    });

    it('a member with no name shows a short readable tail of its id, not its prefix', () => {
      const shown = cellsOf(new Map([[ALICE, 'Alice']]));
      expect(shown.map((w) => w.actor)).toEqual(['…bler1', '…bler2']); // tails of the ids
      expect(shown[0]!.actor).not.toMatch(/^char|^off/);
      expect(shown[0]!.actor.startsWith('…')).toBe(true);
    });
  });

  it('a run with no table has no table row', () => {
    const timeline = timelineOf(start, []);
    expect(timeline.rows.some((r) => r.table)).toBe(false);
  });
});
