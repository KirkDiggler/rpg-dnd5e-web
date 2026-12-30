import type { TossTray } from '@/components/ui/dice/playground/TossTray';
import { clone as copy } from '@bufbuild/protobuf';
import {
  GameTableSchema,
  TableMoveSend as S,
  type GameTable,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { type ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TablePanel } from './TablePanel';
import {
  ANA,
  ANA_ACTIVE,
  ANA_UNDER_CUP,
  BO,
  NAMES,
  offer,
  offers,
} from './tables.test-fixtures';
const clone = (t: GameTable) => copy(GameTableSchema, t);

// Exercise the actual throw planner. Substitute only the WebGL canvas.
vi.mock('@/components/ui/dice/playground/TossTray', () => ({
  TossTray: ({
    playback,
    previous,
    selection,
  }: ComponentProps<typeof TossTray>) => (
    <div data-testid="surface">
      {previous?.flatMap((p) =>
        p.rolls.map((r) => `kept d${r.sides}:${r.value}`)
      )}
      {playback?.rolls.map((r, i) => (
        <button
          key={i}
          disabled={!selection}
          aria-pressed={selection?.picked.includes(i)}
          onClick={() => selection?.toggle(i)}
        >{`mesh ${i} d${r.sides}:${r.value}`}</button>
      ))}
    </div>
  ),
}));
beforeEach(() => {
  vi.stubGlobal('WebGL2RenderingContext', class {});
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function configured() {
  const table = clone(ANA_ACTIVE);
  Object.assign(table.game!, {
    id: 'lanterns',
    name: 'Lanterns',
    sides: 8,
    dice: 3,
    faceScores: [2, 1, 3, 4, 5, 6, 7, 0],
    keepAtLeast: 2,
    words: { pot: { one: 'kitty' } },
  });
  table.hand!.seats = [
    {
      ...table.hand!.seats.find((s) => s.memberId === ANA)!,
      kept: [],
      rolled: [8, 4, 8],
    },
  ];
  return table;
}
function panel(table = configured()) {
  return {
    table,
    viewerMember: ANA,
    memberNames: NAMES,
    playing: null,
    busy: false,
    onMove: vi.fn(),
    answer: {
      offers: offers(offer(S.KEEP, { atLeast: 2 })),
      seq: 1,
      arrivedAt: 0,
    },
  };
}
const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;
it('plays 3d8, shares duplicate-face picks with the keyboard, and submits only the offered indices', async () => {
  const props = panel();
  const view = render(<TablePanel {...props} />);
  expect(screen.getByText(/Kitty/)).toBeTruthy();
  const last = await screen.findByText('mesh 2 d8:8', {}, { timeout: 4000 });
  // Even reduced motion settles on the next timer, after the mesh mounts.
  await waitFor(() => expect(last.hasAttribute('disabled')).toBe(false));
  fireEvent.click(last);
  expect(button('Keep').disabled).toBe(true);
  const twins = screen.getAllByRole('button', { name: 'Die showing 8' });
  expect(twins.map((t) => t.getAttribute('aria-pressed'))).toEqual([
    'false',
    'true',
  ]);
  fireEvent.click(twins[0]);
  expect(button('mesh 0 d8:8').getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(button('Replay'));
  await waitFor(() => expect(button('mesh 2 d8:8').disabled).toBe(false));
  expect(props.onMove).not.toHaveBeenCalled();
  view.rerender(
    <TablePanel
      {...props}
      answer={{ ...props.answer, seq: 2, offers: offers() }}
    />
  );
  expect(button('mesh 2 d8:8').disabled).toBe(true);
  expect(button('Keep').disabled).toBe(true);
  view.rerender(<TablePanel {...props} />);
  fireEvent.click(button('Compact'));
  expect(screen.queryByTestId('surface')).toBeNull();
  fireEvent.click(button('Keep'));
  expect(props.onMove.mock.calls).toEqual([
    [{ case: 'keep', value: { picks: [0, 2] } }],
  ]);
});
it('uses the configured d8 and the offered move, not a six-face Palm preset', async () => {
  const p = panel();
  p.table.game!.rollBeatSeconds = 3;
  p.table.hand!.seats[0].underCup = true;
  p.answer.offers = offers(
    offer(S.SHOW),
    offer(S.TURN, { move: 'tilt', pieces: [0, 1, 2], faces: [2, 7, 8] })
  );
  const onTurn = vi.fn().mockResolvedValue(undefined);
  render(<TablePanel {...p} tavern onShow={vi.fn()} onTurn={onTurn} />);
  fireEvent.click(await screen.findByText('mesh 2 d8:8'));
  expect(screen.getAllByRole('button', { name: /^Turn to / })).toHaveLength(8);
  expect(button('Turn to 8').disabled).toBe(true);
  expect(button('Turn to 3').disabled).toBe(true);
  fireEvent.click(button('Turn to 7'));
  await waitFor(() =>
    expect(onTurn).toHaveBeenCalledWith(
      2,
      7,
      expect.objectContaining({ move: 'tilt' })
    )
  );
  expect(p.onMove).not.toHaveBeenCalled();
});
it('never falls back to picking keeps when a private turn offer covers only one mesh', async () => {
  const p = panel(clone(ANA_UNDER_CUP));
  p.answer.offers = offers(
    offer(S.SHOW),
    offer(S.TURN, { move: 'tilt', pieces: [0], faces: [2, 5] })
  );
  render(<TablePanel {...p} onShow={vi.fn()} onTurn={vi.fn()} />);
  await screen.findByText('mesh 0 d6:5');
  const dice = screen.getAllByRole('button', { name: /^mesh / });
  expect(dice).toHaveLength(4);
  for (const die of dice) expect(die.hasAttribute('disabled')).toBe(true);
  fireEvent.click(button('Die showing 5'));
  expect(button('Turn to 2').disabled).toBe(false);
  expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
});
it('puts timed dice at rest immediately for Palm and keeps the changed die visible without rerolling', async () => {
  const p = {
    ...panel(clone(ANA_UNDER_CUP)),
    onShow: vi.fn(),
    onTurn: vi.fn(),
    answer: {
      seq: 1,
      arrivedAt: 0,
      offers: offers(
        offer(S.SHOW),
        offer(S.TURN, {
          move: 'palm',
          pieces: [0, 1, 2, 3],
          faces: [1, 2, 3, 4, 5, 6],
        })
      ),
    },
  };
  const view = render(<TablePanel {...p} />);
  const mesh = await screen.findByText('mesh 0 d6:5');
  expect(screen.queryByText('Replay')).toBeNull();
  fireEvent.click(mesh);
  expect(button('Turn to 5').disabled).toBe(true);
  fireEvent.click(button('Cancel turn'));
  const table = clone(p.table);
  const seat = table.hand!.seats.find((x) => x.memberId === ANA)!;
  seat.turned = true;
  seat.rolled[0] = 3;
  view.rerender(<TablePanel {...p} table={table} />);
  expect(await screen.findByText('mesh 0 d6:3')).toBeTruthy();
  expect(screen.queryByText('Replay')).toBeNull();
});
it('draws only confirmed keeps and never mounts another seat’s private roll', async () => {
  const props = panel(clone(ANA_ACTIVE));
  const seat = props.table.hand!.seats.find((s) => s.memberId === ANA)!;
  seat.underCup = true;
  const view = render(<TablePanel {...props} viewerMember={BO} />);
  expect(screen.queryByRole('button', { name: 'Compact' })).toBeNull();
  seat.underCup = false;
  view.rerender(
    <TablePanel {...props} table={clone(props.table)} viewerMember={BO} />
  );
  const die = await screen.findByText('mesh 0 d6:5');
  expect((die as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByTestId('surface').textContent).toContain('kept d6:3');
});
it.each([
  [7, 3],
  [8, 5],
  [6, 6],
])(
  'keeps all keyboard faces for unsupported d%i pool of %i',
  (sides, count) => {
    const props = panel();
    props.table.game!.sides = sides;
    props.table.game!.dice = count;
    props.table.hand!.seats[0].rolled = Array(count).fill(2);
    render(<TablePanel {...props} />);
    expect(screen.queryByRole('button', { name: 'Compact' })).toBeNull();
    expect(
      screen.getAllByRole('button', { name: 'Die showing 2' })
    ).toHaveLength(count);
  }
);
