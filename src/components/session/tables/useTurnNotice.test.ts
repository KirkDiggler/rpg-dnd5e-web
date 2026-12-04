import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useTurnNotice } from './useTurnNotice';

function mount() {
  return renderHook(() => {
    const [notice, setNotice] = useState<string | null>(null);
    return { notice, setNotice, ...useTurnNotice(setNotice) };
  });
}

describe('useTurnNotice', () => {
  it('a failed Turn shows its sentence, and my TURNED step clears it', () => {
    const { result } = mount();
    act(() => result.current.onFailed(new Error('[unavailable] fetch failed')));
    expect(result.current.notice).toBe('The table could not be reached.');
    act(() => result.current.onTurned());
    expect(result.current.notice).toBeNull();
  });

  it('leaves another move’s notice alone', () => {
    const { result } = mount();
    act(() => result.current.onFailed(new Error('[unavailable] fetch failed')));
    act(() => result.current.setNotice('It is not your turn.'));
    act(() => result.current.onTurned());
    expect(result.current.notice).toBe('It is not your turn.');
  });

  it('clears nothing when no Turn failed', () => {
    const { result } = mount();
    act(() => result.current.setNotice('It is not your turn.'));
    act(() => result.current.onTurned());
    expect(result.current.notice).toBe('It is not your turn.');
  });
});
