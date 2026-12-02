import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { usePropDrawers } from './usePropDrawers';
import { placementTransform } from './worldBuildingPointer';

describe('Studio prop placement', () => {
  beforeEach(() => localStorage.clear());

  it('uses the same floor-relative transform for a ground or supported prop', () => {
    expect(
      placementTransform({ kind: 'ground', point: { x: 2, z: -3 } }, 180)
    ).toEqual({ x: 2, y: 0, z: -3, rotationY: Math.PI });
    expect(
      placementTransform(
        {
          kind: 'surface',
          supportId: 'counter',
          point: { x: 2, y: 0.8, z: -3 },
        },
        90
      )
    ).toEqual({ x: 2, y: 0.8, z: -3, rotationY: Math.PI / 2 });
  });

  it('reopens a curated list by asset ref independently of its saved search', () => {
    const first = renderHook(usePropDrawers);
    act(() => first.result.current.create('Markets'));
    act(() => first.result.current.toggle('stall'));
    act(() => first.result.current.toggle('oak'));
    act(() => first.result.current.saveSearch('market'));
    first.unmount();
    const next = renderHook(usePropDrawers);
    act(() => next.result.current.setName('Markets'));
    expect(next.result.current.drawer.refs).toEqual(['stall', 'oak']);
    act(() => next.result.current.toggle('stall'));
    expect(next.result.current.drawer.refs).toEqual(['oak']);
    expect(next.result.current.library.searches).toEqual(['market']);
  });
});
