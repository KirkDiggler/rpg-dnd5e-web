import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TavernTable } from './TavernTable';
import { opening, snapshot } from './tavernHand';
vi.mock('@/components/ui/dice/playground/TossTray', () => ({
  TossTray: () => <div data-testid="meshes" />,
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));
it.each(['wood', 'stone', 'unknown'])(
  'previews %s without changing the hand',
  (look) => {
    const url = location.href;
    try {
      window.history.replaceState(
        {},
        '',
        `?concept=tavern-table&preview=1&look=${look}`
      );
      render(<TavernTable />);
      const board = screen.getByLabelText(
        look === 'unknown'
          ? 'Felt table'
          : look === 'wood'
            ? 'Wooden table'
            : 'Stone table'
      );
      expect(board.dataset.look).toBe(look === 'unknown' ? 'felt' : look);
      expect(board.dataset.shape).toBe(look === 'unknown' ? 'ring' : 'rect');
      click('6 seats');
      expect(within(board).getAllByLabelText('Open seat')).toHaveLength(3);
      click('8 seats');
      expect(within(board).getAllByLabelText('Open seat')).toHaveLength(5);
      click('Roll');
      click('Watch as Bo');
      expect(screen.getByText('Cup down')).toBeTruthy();
      expect(screen.queryByTestId('meshes')).toBeNull();
      click('Compact');
      expect(
        screen.getByLabelText('Table summary').hasAttribute('data-look')
      ).toBe(false);
      expect(screen.queryByLabelText('Open seat')).toBeNull();
    } finally {
      window.history.replaceState({}, '', url);
    }
  }
);

it.each(['felt', 'wood', 'stone'])(
  'offers the recorded Perception and Palm checks on %s',
  (look) => {
    const url = location.href;
    try {
      window.history.replaceState(
        {},
        '',
        `?concept=tavern-table&preview=1&panel=1&felt=1${look === 'felt' ? '' : `&look=${look}`}`
      );
      render(<TavernTable />);
      expect(
        screen.getByLabelText(
          look === 'felt'
            ? 'Felt table'
            : look === 'wood'
              ? 'Wooden table'
              : 'Stone table'
        )
      ).toBeTruthy();
      click('Watch');
      expect(
        screen.getByRole('button', { name: 'Watch Ana · Perception' })
      ).toBeTruthy();
      click('Roll');
      click('Die showing 5');
      click('Turn to 3');
      click('Watch Ana · Perception');
      click('Skip animation');
      expect(screen.getByText('Sleight of Hand')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Show' })).toBeTruthy();
    } finally {
      window.history.replaceState({}, '', url);
    }
  }
);
it('projects a closed cup without private faces, picks, offers or the next outcome', () => {
  const hand = { ...opening, phase: 'cupped' as const, picks: [0, 3] };
  const owner = snapshot(hand, 'ana');
  const witness = snapshot(hand, 'guard-a');
  expect(owner.seat.rolled).toEqual([3, 1, 5, 3, 2]);
  expect(witness.seat.rolled).toEqual([]);
  expect(witness.step.faces).toEqual([]);
  expect(witness.picks).toEqual([]);
  expect(witness.offers.moves).toEqual([]);
  expect(witness.history.some((h) => h.id === 'ana')).toBe(false);
  expect(witness).not.toHaveProperty('reply');
});
it('keeps seat order relative to the viewer and reveals the same dice without a fresh throw', () => {
  render(<TavernTable />);
  vi.useFakeTimers();
  click('8 seats');
  expect(screen.getAllByLabelText('Open seat')).toHaveLength(5);
  click('Roll');
  click('Watch as Bo');
  expect(screen.queryByTestId('meshes')).toBeNull();
  expect(screen.getByText('Cup down')).toBeTruthy();
  expect(
    within(screen.getByRole('region', { name: 'Table' })).queryByRole(
      'button',
      { name: /^Die showing/ }
    )
  ).toBeNull();
  act(() => vi.advanceTimersByTime(5000));
  click('Advance to Show');
  expect(screen.getByTestId('meshes')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
  click('Play as Ana');
  const twins = screen.getAllByRole('button', { name: 'Die showing 3' });
  twins.forEach((t) => fireEvent.click(t));
  click('Keep');
  click('Compact');
  const history = within(screen.getByRole('region', { name: 'Hand history' }));
  expect(history.getByText('Ana')).toBeTruthy();
  expect(history.getAllByLabelText('Die showing 5').length).toBeGreaterThan(0);
  click('Roll');
  expect(history.getByText('Ana')).toBeTruthy();
  act(() => vi.advanceTimersByTime(5000));
  click('Show');
  expect(history.getAllByText('Ana')).toHaveLength(2);
  const rows = history.getAllByRole('button');
  for (const row of rows)
    expect(within(row).getAllByRole('img')).toHaveLength(5);
  expect(
    within(rows[0]).getAllByLabelText('Held before this cup')
  ).toHaveLength(2);
  expect(within(rows[1]).getAllByLabelText('Kept this cup')).toHaveLength(2);
  const order = (row: HTMLElement) =>
    within(row)
      .getAllByRole('img')
      .map((d) => d.getAttribute('aria-label'));
  expect(order(rows[1])).toEqual(
    [3, 3, 1, 5, 2].map((n) => `Die showing ${n}`)
  );
  const dov = history.getAllByText('Dov')[1].closest('button')!;
  expect(order(dov)).toEqual([2, 3, 1, 5, 6].map((n) => `Die showing ${n}`));
});
it('plays the three-second comparison through the actual panel, including the turned score', async () => {
  vi.useFakeTimers();
  const url = location.href;
  try {
    window.history.replaceState(
      {},
      '',
      '?concept=tavern-table&preview=1&panel=1&beat=3'
    );
    render(<TavernTable />);
    click('Roll');
    click('Die showing 5');
    click('Turn to 3');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999);
    });
    expect(
      (screen.getByRole('button', { name: 'Show' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    click('Show');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    const threes = screen.getAllByRole('button', { name: 'Die showing 3' });
    expect(threes).toHaveLength(3);
    fireEvent.click(threes[1]);
    click('Keep');
    expect(screen.getByText('Total 0')).toBeTruthy();
  } finally {
    window.history.replaceState({}, '', url);
  }
});
it('keeps every turn face in the same slot and disables the current face', () => {
  vi.useFakeTimers();
  render(<TavernTable />);
  click('Roll');
  const slots = (n: number) => {
    click(`Die showing ${n}`);
    const faces = within(
      screen.getByRole('group', { name: 'Turn die' })
    ).getAllByRole('button', { name: /Turn to/ });
    expect(faces).toHaveLength(6);
    expect(
      faces
        .filter((f) => f.hasAttribute('disabled'))
        .map((f) => f.getAttribute('aria-label'))
    ).toEqual([`Turn to ${n}`]);
    click('Cancel turn');
    return faces.map((f) => [
      f.getAttribute('aria-label'),
      f.style.left,
      f.style.top,
    ]);
  };
  expect(slots(5)).toEqual(slots(1));
});
it('keeps the turn picker open through readiness, shows all dice and records only the selected duplicate', () => {
  vi.useFakeTimers();
  render(<TavernTable />);
  click('Roll');
  const show = screen.getByRole('button', {
    name: 'Show',
  }) as HTMLButtonElement;
  expect(show.disabled).toBe(true);
  click('Show');
  expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
  click('Die showing 5');
  act(() => vi.advanceTimersByTime(5000));
  expect(show.disabled).toBe(false);
  click('Turn to 3');
  expect(screen.queryByRole('button', { name: 'Keep' })).toBeNull();
  click('Show');
  const threes = screen.getAllByRole('button', { name: 'Die showing 3' });
  expect(threes).toHaveLength(3);
  fireEvent.click(threes[1]);
  click('Keep');
  const row = within(
    screen.getByRole('region', { name: 'Hand history' })
  ).getAllByRole('button')[0];
  expect(
    within(row)
      .getAllByRole('img')
      .map((d) => d.parentElement?.getAttribute('aria-label'))
  ).toEqual(['Kept this cup', null, null, null, null]);
  expect(row.textContent).toContain('0');
});
