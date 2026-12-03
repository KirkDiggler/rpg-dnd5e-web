import { describe, expect, it, vi } from 'vitest';
import { sitOrInteract } from './sitOrInteract';

describe('sitOrInteract', () => {
  it('keeps the creature’s own interact when it offers one', async () => {
    const sit = vi.fn();
    const result = await sitOrInteract({ interact: async () => true, sit });
    expect(result).toBe('interacted');
    expect(sit).not.toHaveBeenCalled();
  });

  it('sits when the creature offers nothing to interact about', async () => {
    const sit = vi.fn();
    expect(await sitOrInteract({ interact: async () => false, sit })).toBe(
      'sat'
    );
    expect(sit).toHaveBeenCalledOnce();
  });

  it('sits when the interact is refused, so the sit refusal is what reads', async () => {
    const sit = vi.fn();
    const interact = async () => {
      throw new Error('[failed_precondition] nothing to say');
    };
    expect(await sitOrInteract({ interact, sit })).toBe('sat');
    expect(sit).toHaveBeenCalledOnce();
  });
});
