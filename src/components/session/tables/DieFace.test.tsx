import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DieFace } from './DieFace';

describe('DieFace', () => {
  it.each([1, 2, 3, 4, 5, 6])(
    'a d6 face draws as many pips as it shows (%i)',
    (face) => {
      const { container } = render(
        <DieFace face={face} sides={6} size="small" />
      );
      expect(container.querySelectorAll('[data-pip]')).toHaveLength(face);
    }
  );

  it('a d8 face shows its number', () => {
    const { container } = render(<DieFace face={7} sides={8} size="large" />);
    expect(container.querySelectorAll('[data-pip]')).toHaveLength(0);
    expect(
      screen.getByRole('img', { name: 'Die showing 7' }).textContent
    ).toContain('7');
  });

  it('a selectable die is a pressed button that toggles', () => {
    const onToggle = vi.fn();
    render(
      <DieFace face={4} sides={6} size="large" selected onToggle={onToggle} />
    );
    const button = screen.getByRole('button', { name: 'Die showing 4' });
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('a die with no toggle is not a button', () => {
    render(<DieFace face={4} sides={6} size="small" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
