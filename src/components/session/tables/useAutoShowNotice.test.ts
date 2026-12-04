import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { SHOW_RETRY_NOTICE, useAutoShowNotice } from './useAutoShowNotice';

function mount() {
  return renderHook(() => {
    const [notice, setNotice] = useState<string | null>(null);
    return { notice, setNotice, ...useAutoShowNotice(setNotice) };
  });
}

describe('useAutoShowNotice', () => {
  it('a dropped connection reads as a connection sentence', () => {
    const { result } = mount();
    act(() => result.current.onFailed(new Error('[unavailable] fetch failed')));
    expect(result.current.notice).toBe(SHOW_RETRY_NOTICE);
  });

  it('a real refusal reads as its own sentence', () => {
    const { result } = mount();
    act(() =>
      result.current.onFailed(
        new Error(
          '[failed_precondition] table move: not shown: Show the roll under the cup to the table first.'
        )
      )
    );
    expect(result.current.notice).toBe(
      'Show the roll under the cup to the table first.'
    );
  });

  it('a Show that settles clears its own notice', () => {
    const { result } = mount();
    act(() => result.current.onFailed(new Error('[unavailable] fetch failed')));
    expect(result.current.notice).toBe(SHOW_RETRY_NOTICE);
    act(() => result.current.onSettled());
    expect(result.current.notice).toBeNull();
  });

  it('leaves a notice from anything else alone', () => {
    const { result } = mount();
    act(() => result.current.onFailed(new Error('[unavailable] fetch failed')));
    act(() => result.current.setNotice('It is not your turn.'));
    act(() => result.current.onSettled());
    expect(result.current.notice).toBe('It is not your turn.');
  });
});
