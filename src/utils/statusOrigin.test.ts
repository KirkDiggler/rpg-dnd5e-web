import { describe, expect, it } from 'vitest';
import { originLabel, withOrigin } from './statusOrigin';

describe('status origin words', () => {
  it('reads a ref origin the one way a ref reads', () => {
    expect(
      originLabel({ originKind: 'ref', originId: 'dnd5e:spells:divine-favor' })
    ).toBe('divine favor');
  });

  it('says nothing when the part names no origin', () => {
    expect(originLabel({ originKind: '', originId: '' })).toBe('');
    expect(
      withOrigin('Opportunity Attack', { originKind: '', originId: '' })
    ).toBe('Opportunity Attack');
    expect(withOrigin('Mace', undefined)).toBe('Mace');
  });

  it('adds what gave the status after its name', () => {
    expect(
      withOrigin('Baned', { originKind: 'ref', originId: 'dnd5e:spells:bane' })
    ).toBe('Baned from bane');
    expect(
      withOrigin('', { originKind: 'ref', originId: 'dnd5e:spells:bane' })
    ).toBe('from bane');
  });
});
