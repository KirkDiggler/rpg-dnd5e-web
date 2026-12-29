import { create } from '@bufbuild/protobuf';
import {
  ShortfallReason,
  ShortfallSchema,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { describe, expect, it } from 'vitest';
import { shortfallText } from './shortfallText';

describe('shortfallText (rpg-project#1859)', () => {
  it('shows a held refusal’s own text', () => {
    expect(
      shortfallText(
        create(ShortfallSchema, {
          reason: ShortfallReason.HELD,
          text: 'You are Held; you cannot move.',
        })
      )
    ).toBe('You are Held; you cannot move.');
  });

  it('names the status a not-in-this-world refusal lacks, beside its text', () => {
    expect(
      shortfallText(
        create(ShortfallSchema, {
          reason: ShortfallReason.NOT_IN_THIS_WORLD,
          text: 'This world has no such status.',
          status: 'warmed-up',
        })
      )
    ).toBe('This world has no such status. (warmed up)');
  });

  it('does not repeat a status name the text already says', () => {
    expect(
      shortfallText(
        create(ShortfallSchema, {
          reason: ShortfallReason.NOT_IN_THIS_WORLD,
          text: 'warmed up does nothing in this world.',
          status: 'warmed-up',
        })
      )
    ).toBe('warmed up does nothing in this world.');
  });

  it('never leaves held or not-in-this-world wordless', () => {
    expect(
      shortfallText(create(ShortfallSchema, { reason: ShortfallReason.HELD }))
    ).toBe('held');
    expect(
      shortfallText(
        create(ShortfallSchema, { reason: ShortfallReason.NOT_IN_THIS_WORLD })
      )
    ).toBe('not in this world');
  });

  it('leaves another reason with no text to the caller’s fallback', () => {
    expect(
      shortfallText(
        create(ShortfallSchema, { reason: ShortfallReason.NO_TARGET_IN_REACH })
      )
    ).toBe('');
    expect(shortfallText(undefined)).toBe('');
  });
});
