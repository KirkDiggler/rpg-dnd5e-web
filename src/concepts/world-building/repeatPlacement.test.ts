import { describe, expect, it } from 'vitest';
import { addRepeatedProps, layoutRepeatedProps } from './repeatPlacement';
import { createEmptyScene } from './sceneState';
import { MAX_ITEMS, stringifyScene } from './serialization';

const REF = 'dnd5e:props:dark-fortress:barricade_02';

describe('layoutRepeatedProps', () => {
  it('spaces touching and gapped copies from the projected mesh along the actual stroke', () => {
    const input = {
      start: { x: 0, z: 0 },
      end: { x: 10, z: 0 },
      step: 4,
      originOffset: 0,
      includeStart: true,
      maxCount: 20,
      edge: { width: 4, depth: 2, gap: 0 },
    };
    expect(
      layoutRepeatedProps({ ...input, rotationY: Math.PI / 2 }).transforms[1].x
    ).toBeCloseTo(2);
    expect(
      layoutRepeatedProps({
        ...input,
        end: { x: 0, z: 10 },
        rotationY: Math.PI / 2,
      }).transforms[1].z
    ).toBeCloseTo(4);
    expect(
      layoutRepeatedProps({ ...input, edge: { ...input.edge, gap: 0.5 } })
        .transforms[1].x
    ).toBeCloseTo(4.5);
    expect(() =>
      layoutRepeatedProps({ ...input, edge: { ...input.edge, width: 0 } })
    ).toThrow(/bounds/);
  });
  const centered = {
    step: 2 * Math.sqrt(3),
    originOffset: 0,
    maxCount: 4,
    centerHex: true,
    includeStart: true,
    rotationY: Math.PI / 2,
  };
  it('draws every second hex from the first through the last center, keeping facing when reversed', () => {
    const start = { x: 0.15, z: 0.1 },
      end = { x: 6 * Math.sqrt(3), z: 0.35 };
    const forward = layoutRepeatedProps({ ...centered, start, end });
    const reverse = layoutRepeatedProps({
      ...centered,
      start: end,
      end: start,
    });
    expect(forward.transforms).toHaveLength(4);
    forward.transforms.forEach((p, i) => {
      expect(p.x).toBeCloseTo(i * 2 * Math.sqrt(3));
      expect(p.z).toBeCloseTo(0);
      expect(p.rotationY).toBe(Math.PI / 2);
      expect(reverse.transforms[3 - i].x).toBeCloseTo(p.x);
      expect(reverse.transforms[3 - i].rotationY).toBe(p.rotationY);
    });
    expect(() =>
      layoutRepeatedProps({ ...centered, start, end, maxCount: 3 })
    ).toThrow(/capacity/);
  });
  it('counts only distance along the snapped line on an off-axis drag', () => {
    const row = layoutRepeatedProps({
      ...centered,
      start: { x: 0, z: 0 },
      end: { x: 0, z: 9 },
    });
    // 9 units projects to 4.5 hex intervals, not 5.2. Include the start.
    expect(row.transforms).toHaveLength(3);
    expect(row.transforms[2].z).toBeCloseTo(6);
  });
  it('snaps a diagonal to the grid, and leaves custom center spacing free', () => {
    const start = { x: 0.1, z: 0.1 };
    const diagonal = layoutRepeatedProps({
      ...centered,
      start,
      end: { x: 1.8, z: 3.1 },
    });
    expect(diagonal.transforms[1].x).toBeCloseTo(Math.sqrt(3));
    expect(diagonal.transforms[1].z).toBeCloseTo(3);
    const free = layoutRepeatedProps({
      ...centered,
      centerHex: false,
      step: 1.25,
      start,
      end: { x: 0.1, z: 2.6 },
    });
    expect(free.transforms.map((p) => p.z)).toEqual([0.1, 1.35, 2.6]);
  });
  it('snaps a cardinal run to whole copies', () => {
    const layout = layoutRepeatedProps({
      start: { x: 0, z: 0 },
      end: { x: 6.2, z: 0 },
      step: 2,
      originOffset: 1,
      maxCount: 10,
    });
    expect(layout.count).toBe(3);
    expect(layout.transforms.map((point) => point.x)).toEqual([1, 3, 5]);
    expect(
      layout.transforms.every((point) => point.y === 0 && point.z === 0)
    ).toBe(true);
    expect(layout.snappedEnd).toEqual({ x: 6, z: 0 });
  });

  it('supports reverse and diagonal free-world directions', () => {
    const reverse = layoutRepeatedProps({
      start: { x: 5, z: 0 },
      end: { x: 1, z: 0 },
      step: 2,
      originOffset: 1,
      maxCount: 5,
    });
    expect(reverse.transforms.map(({ x }) => x)).toEqual([4, 2]);
    expect(Math.abs(reverse.transforms[0]!.rotationY)).toBeCloseTo(Math.PI);

    const diagonal = layoutRepeatedProps({
      start: { x: 0, z: 0 },
      end: { x: 3, z: 4 },
      step: 2.5,
      originOffset: 1.25,
      maxCount: 5,
    });
    expect(diagonal.count).toBe(2);
    expect(diagonal.transforms[0]).toMatchObject({ x: 0.75, y: 0, z: 1 });
    expect(diagonal.transforms[0]!.rotationY).toBeCloseTo(
      Math.atan2(-0.8, 0.6)
    );
    expect(diagonal.snappedEnd).toEqual({ x: 3, z: 4 });
  });

  it('uses +X for a one-copy zero drag', () => {
    const layout = layoutRepeatedProps({
      start: { x: 2, z: 3 },
      end: { x: 2, z: 3 },
      step: 2,
      originOffset: 1,
      maxCount: 1,
    });
    expect(layout.transforms[0]).toMatchObject({ x: 3, y: 0, z: 3 });
    expect(layout.transforms[0]!.rotationY).toBeCloseTo(0);
    expect(layout.snappedEnd).toEqual({ x: 4, z: 3 });
  });

  it.each([
    { step: 0, originOffset: 1, maxCount: 2 },
    { step: Number.NaN, originOffset: 1, maxCount: 2 },
    { step: 2, originOffset: -1, maxCount: 2 },
    { step: 2, originOffset: 1, maxCount: 0 },
    { step: 2, originOffset: 1, maxCount: 1.5 },
    { step: 2, originOffset: 1, maxCount: MAX_ITEMS + 1 },
  ])(
    'rejects malformed bounded input %#',
    ({ step, originOffset, maxCount }) => {
      expect(() =>
        layoutRepeatedProps({
          start: { x: 0, z: 0 },
          end: { x: 1, z: 0 },
          step,
          originOffset,
          maxCount,
        })
      ).toThrow();
    }
  );

  it('rejects capacity overflow before allocating transforms', () => {
    expect(() =>
      layoutRepeatedProps({
        start: { x: 0, z: 0 },
        end: { x: 1000, z: 0 },
        step: 2,
        originOffset: 1,
        maxCount: 2,
      })
    ).toThrow(/capacity/i);
  });
});

describe('addRepeatedProps', () => {
  it('creates one ordinary selected prop without a group and preserves the input', () => {
    const scene = createEmptyScene('scene');
    const before = structuredClone(scene);
    const result = addRepeatedProps({
      scene,
      assetRef: REF,
      transforms: [{ x: 1, y: 0, z: 0, rotationY: 0 }],
      idFactory: () => 'piece',
      label: 'Repeated pieces',
    });
    expect(scene).toEqual(before);
    expect(result.selectedIds).toEqual(['piece']);
    expect(result.scene.items).toMatchObject([{ id: 'piece' }]);
    expect(result.scene.items[0]!.parentId).toBeUndefined();
    expect(result.scene.groups).toEqual([]);
    expect(() => stringifyScene(result.scene)).not.toThrow();
  });

  it('creates fresh props parented to one ordinary selected group', () => {
    const ids = ['piece-a', 'piece-b', 'run-group'];
    const result = addRepeatedProps({
      scene: createEmptyScene('scene'),
      assetRef: REF,
      transforms: [
        { x: 1, y: 0, z: 0, rotationY: 0 },
        { x: 3, y: 0, z: 0, rotationY: 0 },
      ],
      idFactory: () => ids.shift()!,
      label: 'Repeated pieces',
    });
    expect(result.selectedIds).toEqual(['run-group']);
    expect(
      result.scene.items.map(({ id, parentId }) => ({ id, parentId }))
    ).toEqual([
      { id: 'piece-a', parentId: 'run-group' },
      { id: 'piece-b', parentId: 'run-group' },
    ]);
    expect(result.scene.groups).toMatchObject([
      { id: 'run-group', label: 'Repeated pieces' },
    ]);
    expect(() => stringifyScene(result.scene)).not.toThrow();
  });

  it('fails atomically for duplicate generated identities', () => {
    const scene = createEmptyScene('scene');
    expect(() =>
      addRepeatedProps({
        scene,
        assetRef: REF,
        transforms: [
          { x: 1, y: 0, z: 0, rotationY: 0 },
          { x: 3, y: 0, z: 0, rotationY: 0 },
        ],
        idFactory: () => 'duplicate',
        label: 'Repeated pieces',
      })
    ).toThrow(/Identity already exists/);
    expect(scene.items).toEqual([]);
    expect(scene.groups).toEqual([]);
  });

  it('rejects live scene-capacity overflow without changing the input', () => {
    const scene = createEmptyScene('scene');
    scene.items = Array.from({ length: MAX_ITEMS - 1 }, (_, index) => ({
      id: `existing-${index}`,
      kind: 'prop' as const,
      assetRef: REF,
      label: 'Existing',
      transform: { x: 0, y: 0, z: 0, rotationY: 0 },
    }));
    const before = structuredClone(scene);
    expect(() =>
      addRepeatedProps({
        scene,
        assetRef: REF,
        transforms: [
          { x: 1, y: 0, z: 0, rotationY: 0 },
          { x: 3, y: 0, z: 0, rotationY: 0 },
        ],
        idFactory: () => 'unused',
        label: 'Repeated pieces',
      })
    ).toThrow(/scene capacity/i);
    expect(scene).toEqual(before);
  });

  it('rejects an empty run', () => {
    expect(() =>
      addRepeatedProps({
        scene: createEmptyScene('scene'),
        assetRef: REF,
        transforms: [],
        idFactory: () => 'id',
        label: 'run',
      })
    ).toThrow(/at least one/i);
  });
});
