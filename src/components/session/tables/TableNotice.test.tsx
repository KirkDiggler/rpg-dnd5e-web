import { TableMoveSend } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TableNotice } from './TableNotice';
import { offer, offers } from './tables.test-fixtures';

describe('TableNotice', () => {
  it('shows a refused sit to a player who is not seated', () => {
    render(
      <TableNotice notice="You are too far from the table." seated={false} />
    );
    expect(screen.getByRole('alert').textContent).toBe(
      'You are too far from the table.'
    );
  });

  it('stays out of the way once seated, where the panel shows it', () => {
    render(<TableNotice notice="It is not your turn." seated />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows nothing without a notice', () => {
    render(<TableNotice notice={null} seated={false} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('TableRefreshNotice and staleSafe', () => {
  it('says the table could not be refreshed, and Try again asks to read', async () => {
    const { TableRefreshNotice } = await import('./TableNotice');
    const onRetry = vi.fn();
    render(<TableRefreshNotice failed onRetry={onRetry} />);
    expect(screen.getByRole('alert').textContent).toContain(
      'The table could not be refreshed.'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows nothing while the read is fine, and a stale answer draws no moves', async () => {
    const { TableRefreshNotice } = await import('./TableNotice');
    render(<TableRefreshNotice failed={false} onRetry={() => {}} />);
    expect(screen.queryByRole('alert')).toBeNull();
    const { staleSafe } = await import('./tableOffers');
    const answer = {
      offers: offers(offer(TableMoveSend.DEAL)),
      arrivedAt: 1,
      seq: 1,
    };
    expect(staleSafe(answer, false)).toBe(answer);
    expect(staleSafe(answer, true)?.offers?.moves).toHaveLength(0);
  });
});
