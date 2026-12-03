import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createRoomDraft } from '../world-building/roomDraft';
import { useRunFold } from './runWatch';
import { StudioWatch } from './StudioWatch';
import { StudioWatchTimeline } from './StudioWatchTimeline';
import { useFollowGuard } from './useFollowGuard';

const draft = createRoomDraft(
  { version: 1, id: 'scene', name: 'Test', items: [], groups: [] },
  'room'
);
const watch = { session: 'file', member: 'peddler' };
const feed = {
  notice: undefined,
  rows: [
    {
      id: '1',
      at: 1n,
      act: 'move:7',
      beat: 'moved',
      fields: { member: 'peddler', position: { x: 1, y: 2 } },
    },
    {
      id: '2',
      at: 1n,
      act: 'move:7',
      beat: 'state',
      fields: { member: 'guard', from: 'patrol', to: 'investigate' },
    },
    {
      id: '3',
      at: 2n,
      act: 'move:9',
      beat: 'moved',
      fields: { member: 'peddler', position: { x: 3, y: 2 } },
    },
    {
      id: '4',
      at: 2n,
      act: 'move:9',
      beat: 'state',
      fields: { member: 'guard', from: 'investigate', to: 'saw' },
    },
    {
      id: '5',
      at: 2n,
      act: 'move:9',
      beat: 'state',
      fields: { member: 'guard', from: 'saw', to: 'clear' },
    },
  ],
};
const opened = {
  fileName: 'test',
  header: null,
  capture: { feed, count: 5, session: 'file' },
};
const replay = { name: 'Test', savedAt: 'today', notes: [], onClose: vi.fn() };
function Harness({ live = false }: { live?: boolean }) {
  const base = useRunFold(watch, draft, feed);
  const { run, controls } = useFollowGuard({
    opened,
    watch,
    draft,
    run: base,
    readBack: null,
    names: new Map(),
    panel: replay,
    error: null,
    open: vi.fn(),
    openText: vi.fn(),
    close: vi.fn(),
  });
  return (
    <>
      <button onClick={() => run.setSelected('guard')}>Guard on map</button>
      <button onClick={() => run.setSelected('peddler')}>Peddler on map</button>
      <button
        onClick={() =>
          controls.pick({
            id: 'saw',
            step: 2,
            through: 4,
            label: 'Saw the customer',
            detail: '',
            cells: [],
          })
        }
      >
        Seek recognition
      </button>
      <output data-testid="intersection">
        {run.selected}:{run.step}:{run.upTo}:{run.view.members.guard?.state}
      </output>
      <StudioWatch
        watch={watch}
        run={run}
        readBack={null}
        onStop={vi.fn()}
        replay={live ? undefined : replay}
        timeline={(onOpenMachine) => (
          <StudioWatchTimeline
            watch={watch}
            run={run}
            draft={draft}
            onOpenMachine={onOpenMachine}
          />
        )}
      />
    </>
  );
}
afterEach(cleanup);
it('switches subject without advancing the exact record boundary, including at the last step', () => {
  render(<Harness />);
  fireEvent.click(screen.getByText('Guard on map'));
  fireEvent.click(screen.getByText('Seek recognition'));
  expect(screen.getByTestId('intersection').textContent).toBe('guard:2:4:saw');
  fireEvent.click(screen.getByText('Peddler on map'));
  expect(screen.getByTestId('intersection').textContent).toBe(
    'peddler:2:4:saw'
  );
  fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }));
  fireEvent.click(
    document.querySelector('[data-member="guard"][data-step="2"]')!
  );
  expect(screen.getByTestId('intersection').textContent).toBe('guard:2:4:saw');
  expect(
    screen.getByRole('tab', { name: 'Timeline' }).getAttribute('aria-selected')
  ).toBe('true');
  fireEvent.click(
    screen.getByRole('button', { name: 'Open machine for peddler' })
  );
  expect(
    screen.getByRole('tab', { name: 'Machine' }).getAttribute('aria-selected')
  ).toBe('true');
  expect(screen.getByTestId('intersection').textContent).toBe(
    'peddler:2:4:saw'
  );
});
it('uses one keyboard-navigable advanced view, with the same transport in expanded mode', () => {
  render(<Harness />);
  fireEvent.click(screen.getByText('Guard on map'));
  expect(screen.queryByTestId('watch-timeline')).toBeNull();
  expect(screen.queryByTestId('watch-trace')).toBeNull();
  const machine = screen.getByRole('tab', { name: 'Machine' });
  machine.focus();
  fireEvent.keyDown(machine, { key: 'ArrowRight' });
  expect(screen.getByTestId('watch-timeline')).toBeTruthy();
  const expand = screen.getByRole('button', { name: 'Expand' });
  expand.focus();
  fireEvent.click(expand);
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.click(dialog.getByRole('button', { name: 'Back' }));
  fireEvent.click(dialog.getByRole('tab', { name: 'Trace' }));
  expect(dialog.getByTestId('watch-trace')).toBeTruthy();
  expect(screen.queryByTestId('watch-timeline')).toBeNull();
  expect(dialog.queryByRole('button', { name: 'Live' })).toBeNull();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(document.activeElement).toBe(expand);
  expect(
    screen.getByRole('tab', { name: 'Trace' }).getAttribute('aria-selected')
  ).toBe('true');
  expect(screen.getByTestId('intersection').textContent).toBe(
    'guard:1:2:investigate'
  );
});
it('switching views does not pause a live watch', () => {
  render(<Harness live />);
  fireEvent.click(screen.getByRole('tab', { name: 'Trace' }));
  expect(
    screen.getByRole('button', { name: 'Live' }).getAttribute('aria-pressed')
  ).toBe('true');
  expect(screen.getByRole('button', { name: 'Stop watching' })).toBeTruthy();
});
