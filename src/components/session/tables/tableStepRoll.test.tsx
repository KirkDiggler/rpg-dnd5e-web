import { create, fromJson } from '@bufbuild/protobuf';
import {
  ActSchema,
  Family,
  RollSchema,
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { formatRollBreakdown } from '../combat-experience/describeAct';
import { ActForm } from '../combat-experience/forms/ActForm';
import { formLines } from '../combat-experience/forms/formLines';
import { TablePanel } from './TablePanel';
import { tableStepLine } from './tableStepLine';
import {
  ANA,
  BETWEEN_HANDS,
  BO,
  NAMES,
  REAL_SAVE_WORKING_ROLL_JSON,
} from './tables.test-fixtures';

afterEach(cleanup);

const name = (id: string) => NAMES.get(id) ?? id;
const real = () => fromJson(RollSchema, REAL_SAVE_WORKING_ROLL_JSON);
const plain = () =>
  create(RollSchema, {
    expression: '1d20+2',
    dice: [12],
    total: 14,
    modifiers: [{ source: 'Constitution', value: 2 }],
    terms: [{ count: 1, dieSize: 20, faces: [12], rolled: [12] }],
  });
const stepOf = (
  kind: TableStepKind,
  seat: string,
  roll?: ReturnType<typeof real>
) =>
  create(TableStepActSchema, {
    kind,
    seatMemberId: seat,
    move: 'drink',
    total: roll?.total ?? 0,
    roll,
  });
const act = (step: ReturnType<typeof stepOf>) =>
  create(ActSchema, {
    session: 's',
    id: 'a1',
    family: Family.ACT,
    body: { case: 'tableStep', value: step },
  });
const ctx = { viewerMember: ANA, memberNames: { [ANA]: 'Ana', [BO]: 'Bo' } };

describe("a table roll reads as combat's roll does (rpg-project#1674)", () => {
  it('a save at disadvantage: the formula names the source, the breakdown shows both dice and the modifier by its source', () => {
    const line = tableStepLine(
      stepOf(TableStepKind.SAVE_WORKING, ANA, real()),
      name,
      {
        viewer: ANA,
      }
    );
    expect(line?.headline).toBe('You drink: 17');
    expect(line?.formula).toBe('drink 17 · disadvantage: Tipsy (placeholder)');
    expect(formatRollBreakdown(line?.roll)).toBe(
      '1d20 [15 of 15, 15] + 2 (Constitution) = 17'
    );
  });

  it('a plain save reads its one die and its modifier by source', () => {
    const line = tableStepLine(
      stepOf(TableStepKind.SAVE_WORKING, ANA, plain()),
      name,
      {
        viewer: ANA,
      }
    );
    expect(line?.formula).toBe('drink 14');
    expect(formatRollBreakdown(line?.roll)).toBe(
      '1d20 [12] + 2 (Constitution) = 14'
    );
  });

  it('a watch and a palm carry their formula and roll too', () => {
    const watched = tableStepLine(
      stepOf(TableStepKind.WATCHED, ANA, plain()),
      name,
      {
        viewer: ANA,
      }
    );
    expect(watched?.formula).toBe('Perception 14');
    expect(watched?.roll).toBeDefined();
    const turned = tableStepLine(
      create(TableStepActSchema, {
        kind: TableStepKind.TURNED,
        seatMemberId: ANA,
        fromFace: 6,
        toFace: 1,
        roll: plain(),
        table: {
          cheats: [
            {
              name: 'Palm',
              kind: 'turn',
              skill: 'dnd5e:skill:sleight-of-hand',
            },
          ],
        },
      }),
      name,
      { viewer: ANA }
    );
    expect(turned?.formula).toBe('Sleight of Hand 14');
    expect(turned?.roll).toBeDefined();
  });

  it("nothing of it is drawn from SAVED, another seat's step, or a step with no roll", () => {
    const mine = tableStepLine(
      stepOf(TableStepKind.SAVE_WORKING, ANA, real()),
      name,
      {
        viewer: ANA,
      }
    );
    expect(mine?.formula).toBeDefined(); // positive first
    const saved = tableStepLine(
      stepOf(TableStepKind.SAVED, ANA, real()),
      name,
      {
        viewer: ANA,
      }
    );
    expect(saved?.headline).toBe('Ana drink: 17');
    expect(saved?.formula).toBeUndefined();
    expect(saved?.roll).toBeUndefined();
    expect(
      tableStepLine(stepOf(TableStepKind.SAVE_WORKING, BO, real()), name, {
        viewer: ANA,
      })
    ).toBeNull();
    const bare = tableStepLine(stepOf(TableStepKind.SAVE_WORKING, ANA), name, {
      viewer: ANA,
    });
    expect(bare?.headline).toBe('You drink: 0');
    expect(bare?.formula).toBeUndefined();
    expect(bare?.roll).toBeUndefined();
  });
});

describe('the event log row draws a table roll through the combat form (rpg-project#1674)', () => {
  it('a save with a roll has a formula line and a folded breakdown', () => {
    const lines = formLines(
      act(stepOf(TableStepKind.SAVE_WORKING, ANA, real())),
      ctx,
      true
    );
    expect(lines?.headline).toBe('You drink: 17');
    expect(lines?.outcome).toBeUndefined();
    const view = render(
      <ActForm
        act={act(stepOf(TableStepKind.SAVE_WORKING, ANA, real()))}
        size="log"
        context={ctx}
      />
    );
    expect(screen.getByTestId('act-form-formula').textContent).toBe(
      'drink 17 · disadvantage: Tipsy (placeholder)'
    );
    expect(screen.getByTestId('story-roll-breakdown').textContent).toBe(
      '1d20 [15 of 15, 15] + 2 (Constitution) = 17'
    );
    view.unmount();
  });

  it('a step with no roll draws no formula and no breakdown', () => {
    render(
      <ActForm
        act={act(stepOf(TableStepKind.SAVE_WORKING, ANA))}
        size="log"
        context={ctx}
      />
    );
    expect(screen.queryByTestId('act-form-formula')).toBeNull();
    expect(screen.queryByTestId('story-roll-breakdown')).toBeNull();
  });

  it('a SAVED row never draws one', () => {
    render(
      <ActForm
        act={act(stepOf(TableStepKind.SAVED, ANA, real()))}
        size="log"
        context={ctx}
      />
    );
    expect(screen.queryByTestId('act-form-formula')).toBeNull();
    expect(screen.queryByTestId('story-roll-breakdown')).toBeNull();
  });
});

describe("the table panel's working line (rpg-project#1674)", () => {
  const panel = (playing: ReturnType<typeof stepOf>) =>
    render(
      <TablePanel
        table={BETWEEN_HANDS}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={playing}
        busy={false}
        onMove={() => {}}
      />
    );

  it("draws the same formula and breakdown under the saver's line", () => {
    panel(stepOf(TableStepKind.SAVE_WORKING, ANA, real()));
    const mine = screen.getByTestId('table-private');
    expect(mine.textContent).toContain('You drink: 17');
    expect(mine.textContent).toContain(
      'drink 17 · disadvantage: Tipsy (placeholder)'
    );
    expect(mine.textContent).toContain(
      '1d20 [15 of 15, 15] + 2 (Constitution) = 17'
    );
  });

  it('draws no working for a saved step', () => {
    panel(stepOf(TableStepKind.SAVED, ANA, real()));
    expect(screen.getByTestId('table-step').textContent).toContain(
      'Ana drink: 17'
    );
    expect(screen.queryByText(/Tipsy/)).toBeNull();
  });
});

describe('the panel shows both dice without a click (rpg-project#1674)', () => {
  // His case: two d20, a 20 and a 7, the 7 kept at disadvantage.
  const dropped = () =>
    create(RollSchema, {
      expression: '1d20+2',
      dice: [7],
      total: 9,
      modifiers: [{ source: 'Constitution', value: 2 }],
      terms: [
        {
          count: 1,
          dieSize: 20,
          faces: [7],
          rolled: [20, 7],
          keptIndices: [1],
          sourceName: 'Constitution',
        },
      ],
      influences: [
        {
          kind: 2,
          sourceRef: 'tipsy',
          name: 'Tipsy (placeholder)',
        },
      ],
    });
  const render9 = () =>
    render(
      <TablePanel
        table={BETWEEN_HANDS}
        viewerMember={ANA}
        memberNames={NAMES}
        playing={stepOf(TableStepKind.SAVE_WORKING, ANA, dropped())}
        busy={false}
        onMove={() => {}}
      />
    );

  it('the Breakdown is open, and says which die was dropped', () => {
    render9();
    const text = screen.getByTestId('story-roll-breakdown');
    expect(text.textContent).toBe('1d20 [7 of 20, 7] + 2 (Constitution) = 9');
    expect((text.closest('details') as HTMLDetailsElement).open).toBe(true);
  });

  it('the working is drawn once, under "Yours alone this hand"; the step line keeps its headline', () => {
    render9();
    expect(screen.getAllByTestId('story-roll-breakdown')).toHaveLength(1);
    expect(screen.getAllByTestId('table-step-formula')).toHaveLength(1);
    const step = screen.getByTestId('table-step');
    expect(step.textContent).toContain('You drink: 9'); // positive first
    expect(step.textContent).not.toContain('Tipsy');
    expect(screen.getByTestId('table-private').textContent).toContain('Tipsy');
  });

  it("the event log's row for a table step shows the dice without a click too", () => {
    render(
      <ActForm
        act={act(stepOf(TableStepKind.SAVE_WORKING, ANA, dropped()))}
        size="log"
        context={ctx}
      />
    );
    const text = screen.getByTestId('story-roll-breakdown');
    expect(text.textContent).toBe('1d20 [7 of 20, 7] + 2 (Constitution) = 9');
    expect((text.closest('details') as HTMLDetailsElement).open).toBe(true);
  });

  it("an attack row's Breakdown is still folded", () => {
    const attack = create(ActSchema, {
      session: 's',
      id: 'a2',
      family: Family.ACT,
      body: {
        case: 'attack',
        value: {
          by: { kind: 1, id: ANA },
          to: { kind: 1, id: BO },
          outcome: 2,
          roll: { ...dropped(), against: 13, beaten: false, total: 9 },
        },
      },
    } as never);
    render(<ActForm act={attack} size="log" context={ctx} />);
    const text = screen.getByTestId('story-roll-breakdown'); // positive first: it is drawn
    expect(text.textContent).toContain('1d20 [7 of 20, 7]');
    expect((text.closest('details') as HTMLDetailsElement).open).toBe(false);
  });
});
