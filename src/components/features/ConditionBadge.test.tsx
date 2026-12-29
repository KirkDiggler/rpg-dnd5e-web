// @vitest-environment jsdom
import { create } from '@bufbuild/protobuf';
import { ConditionSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/common_pb';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConditionBadge } from './ConditionBadge';

afterEach(cleanup);

const titleOf = (name: string) =>
  screen.getByText(name).closest('div')?.getAttribute('title') ?? '';

describe('ConditionBadge', () => {
  it('shows a held status’s uses as the bare number the server sent', () => {
    const condition = create(ConditionSchema, {
      name: 'Warding Flare',
      source: 'dnd5e:features:warding_flare',
      notes: 'Impose disadvantage on an attack against you.',
      have: { uses: 1 },
    });
    render(<ConditionBadge condition={condition} />);
    expect(screen.getByText('1')).toBeTruthy();
    expect(titleOf('Warding Flare')).toBe(
      'Warding Flare - 1 - Impose disadvantage on an attack against you.'
    );
  });

  it('shows a spent count as 0, not as no count', () => {
    const condition = create(ConditionSchema, {
      name: 'Warding Flare',
      have: { uses: 0 },
    });
    render(<ConditionBadge condition={condition} />);
    expect(screen.getByText('0')).toBeTruthy();
  });

  it('shows any other key with its number, exactly as given', () => {
    const condition = create(ConditionSchema, {
      name: 'Charged',
      have: { uses: 2, charges: 3 },
    });
    render(<ConditionBadge condition={condition} />);
    expect(screen.getByText('2 · charges 3')).toBeTruthy();
  });

  it('adds nothing for a status that keeps no count', () => {
    const condition = create(ConditionSchema, {
      name: 'Raging',
      source: 'dnd5e:features:rage',
      notes: 'Rulebook-authored description',
    });
    const { container } = render(<ConditionBadge condition={condition} />);
    expect(container.querySelectorAll('span')).toHaveLength(2);
    expect(titleOf('Raging')).toBe('Raging - Rulebook-authored description');
  });
});
