import { describe, expect, it } from 'vitest';
import type { MeasuredWorldPropBounds } from './placementGuides';
import { addProp, createEmptyScene } from './sceneState';
import { arrangeSelection } from './selectionArrangement';

function fixture() {
  let scene = createEmptyScene('test');
  for (const [id, x, z, rotationY] of [
    ['a', -5, 0, 0],
    ['z', 0.1, 0.1, Math.PI / 2],
    ['b', 9, -0.2, 0],
    ['cup', -4, 0, 0],
  ] as const) {
    scene = addProp(
      scene,
      'table',
      { x, y: 2, z, rotationY },
      id,
      id === 'cup' ? { supportId: 'a' } : {}
    );
  }
  return scene;
}
const ids = ['z', 'a', 'b', 'cup'];
const measured = new Map<string, MeasuredWorldPropBounds>(
  ids.map((id) => [
    id,
    {
      assetRef: 'table',
      bounds: { width: 4, depth: 2, height: 1, minY: 0, maxY: 1 },
    },
  ])
);

describe('arrange selected roots', () => {
  it('measures hex intervals along a north-south stall row without snapping or flipping', () => {
    const scene = fixture();
    for (const item of scene.items) {
      const t = item.transform;
      t.z = t.x;
      t.x = 3.4;
    }
    const result = arrangeSelection(scene, ids, {
      kind: 'row',
      direction: 'current',
      spacing: 2,
    });
    expect(result.items.map((i) => i.transform.x)).toEqual([
      3.4, 3.4, 3.4, 3.4,
    ]);
    expect(result.items[1].transform).toEqual(scene.items[1].transform);
    expect(result.items[0].transform.z).toBeCloseTo(0.1 - 2 * Math.sqrt(3));
    expect(result.items[2].transform.z).toBeCloseTo(0.1 + 2 * Math.sqrt(3));
    expect(result.items[3].transform.z).toBeCloseTo(
      result.items[0].transform.z + 1
    );
  });
  it('projects physical bounds on the chosen axis and preserves the anchor for custom hex-axis distances', () => {
    const scene = fixture();
    const z = arrangeSelection(
      scene,
      ids,
      { kind: 'space', direction: 'z', mode: 'edge', distance: 1 },
      measured
    );
    expect(z.items.slice(0, 3).map((i) => i.transform.x)).toEqual([
      0.1, 0.1, 0.1,
    ]);
    expect(z.items[0].transform.z).toBeCloseTo(0.1 - 4);
    const x = arrangeSelection(scene, ids, {
      kind: 'row',
      direction: 'x',
      spacing: 1,
    });
    expect(x.items[0].transform.z).toBe(0.1);
    expect(x.items[0].transform.x).toBeCloseTo(0.1 - Math.sqrt(3));
    const grid = arrangeSelection(scene, ids, {
      kind: 'space',
      direction: 'hex',
      mode: 'custom',
      distance: 5,
    });
    expect(grid.items[2].transform).toMatchObject({ x: 5.1, z: 0.1 });
  });
  it('re-spaces a row from a middle anchor using each facing and keeps supports attached', () => {
    const scene = fixture();
    for (const item of scene.items) item.transform.z = 0;
    const op = { kind: 'space', mode: 'edge', distance: 0 } as const;
    expect(() => arrangeSelection(scene, ids, op)).toThrow(/bounds/);
    const result = arrangeSelection(scene, ids, op, measured);
    expect(result.items[0].transform.x).toBeCloseTo(-2.9);
    expect(result.items[2].transform.x).toBeCloseTo(3.1);
    expect(result.items[3].transform.x).toBeCloseTo(-1.9);
    const custom = arrangeSelection(scene, ids, {
      kind: 'space',
      mode: 'custom',
      distance: 1.5,
    });
    expect(custom.items[2].transform.x).toBeCloseTo(1.6);
  });
  it('aligns to first pick and translates supported props once', () => {
    const scene = fixture();
    const result = arrangeSelection(scene, ids, { kind: 'align', axis: 'x' });
    expect(result.items[0].transform).toMatchObject({ x: 0.1, z: 0, y: 2 });
    expect(result.items[3].transform.x).toBeCloseTo(1.1);
    expect(scene.items[0].transform.x).toBe(-5);
  });
  it('distributes centers without moving the extremes', () => {
    const result = arrangeSelection(fixture(), ids, {
      kind: 'distribute',
      axis: 'x',
    });
    expect(result.items.map((i) => i.transform.x)).toEqual([-5, 2, 9, -4]);
  });
  it('rotates in place, carrying decorations around their own table, then resets', () => {
    const result = arrangeSelection(fixture(), ids, { kind: 'match' });
    expect(result.items[0].transform).toMatchObject({
      x: -5,
      z: 0,
      rotationY: Math.PI / 2,
    });
    expect(result.items[3].transform.z).toBeCloseTo(-1);
    const reset = arrangeSelection(result, ids, { kind: 'reset' });
    expect(reset.items.every((i) => i.transform.rotationY === 0)).toBe(true);
    expect(reset.items[3].transform.x).toBeCloseTo(-4);
  });
  it('projects rotated physical edges in both directions from a middle anchor and refuses missing bounds', () => {
    const op = { kind: 'gap', axis: 'x', gap: 1 } as const;
    expect(() => arrangeSelection(fixture(), ids, op)).toThrow(/bounds/i);
    const result = arrangeSelection(fixture(), ids, op, measured);
    expect(result.items[0].transform.x).toBeCloseTo(-3.9);
    expect(result.items[2].transform.x).toBeCloseTo(4.1);
  });
  it('snaps independently or lays a row out every second hex around the first pick', () => {
    const snap = arrangeSelection(fixture(), ids, { kind: 'snap' });
    expect(snap.items[0].transform.x).toBeCloseTo(-3 * Math.sqrt(3));
    const result = arrangeSelection(fixture(), ids, {
      kind: 'row',
      spacing: 2,
    });
    expect(result.items[1].transform).toMatchObject({
      x: 0,
      z: 0,
      y: 2,
      rotationY: Math.PI / 2,
    });
    expect(result.items[0].transform.x).toBeCloseTo(-2 * Math.sqrt(3));
    expect(result.items[2].transform.x).toBeCloseTo(2 * Math.sqrt(3));
    expect(result.items[2].transform.z).toBe(0);
  });
});
