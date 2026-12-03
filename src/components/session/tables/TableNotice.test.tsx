import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TableNotice } from './TableNotice';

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
