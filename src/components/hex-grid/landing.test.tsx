import ReactThreeTestRenderer from '@react-three/test-renderer';
import { useRef } from 'react';
import type { Group } from 'three';
import { expect, it, vi } from 'vitest';
import { type CubeCoord, cubeToWorld } from './hexMath';
import { SECONDS_PER_HEX_STEP, useHexMovePath } from './useHexMovePath';

it('reports the real destination at each landing, not the repeated start of a route', async () => {
  const landed = vi.fn(),
    complete = vi.fn();
  const origin = { x: -5, y: -10, z: 15 },
    a = { x: -6, y: -9, z: 15 },
    b = { x: -6, y: -8, z: 14 },
    c = { x: -7, y: -7, z: 14 };
  function Token({
    path,
    seq,
    continuedFrom,
  }: {
    path?: CubeCoord[];
    seq?: number;
    continuedFrom?: number;
  }) {
    const group = useRef<Group>(null);
    useHexMovePath(
      origin,
      path,
      seq,
      1,
      0,
      group,
      undefined,
      complete,
      false,
      { speed: 1, canAdvance: () => true, onLanding: landed },
      continuedFrom
    );
    return <group ref={group} />;
  }
  const scene = await ReactThreeTestRenderer.create(<Token />);
  await scene.update(<Token seq={1} path={[a]} />);
  await scene.advanceFrames(1, SECONDS_PER_HEX_STEP / 2);
  expect(landed).not.toHaveBeenCalled();
  await scene.advanceFrames(1, SECONDS_PER_HEX_STEP / 2);
  expect(landed.mock.calls).toEqual([[1, a]]);
  await scene.update(<Token seq={2} path={[a, b, c]} />);
  await scene.advanceFrames(1, SECONDS_PER_HEX_STEP);
  expect(landed.mock.calls).toEqual([
    [1, a],
    [2, b],
  ]);
  expect(complete.mock.calls).toEqual([[1]]);
  await scene.advanceFrames(1, SECONDS_PER_HEX_STEP);
  expect(landed.mock.calls).toEqual([
    [1, a],
    [2, b],
    [2, c],
  ]);
  expect(scene.scene.children[0].instance.position.x).toBeCloseTo(
    cubeToWorld(c, 1).x
  );
  expect(complete.mock.calls).toEqual([[1], [2]]);
  await scene.unmount();
});
