import {
  cubeToWorld,
  HEX_SIZE,
  worldToCube,
} from '@/components/hex-grid/hexMath';
import { projectedSpan } from './rowSpacing';
import { addProp, groupSelection } from './sceneState';
import { MAX_ITEMS } from './serialization';
import type {
  IdFactory,
  WorldPoint,
  WorldScene,
  WorldTransform,
} from './types';

export interface RepeatLayoutInput {
  start: WorldPoint;
  end: WorldPoint;
  step: number;
  originOffset: number;
  maxCount: number;
  /** Center spacing includes both endpoints; width tiling counts segments. */
  includeStart?: boolean;
  centerHex?: boolean;
  edge?: { width: number; depth: number; gap: number };
  rotationY?: number;
}

export interface RepeatLayout {
  transforms: WorldTransform[];
  count: number;
  snappedEnd: WorldPoint;
}

export interface AddRepeatedPropsInput {
  scene: WorldScene;
  assetRef: string;
  transforms: readonly WorldTransform[];
  idFactory: IdFactory;
  label: string;
}

export interface AddRepeatedPropsOutput {
  scene: WorldScene;
  selectedIds: string[];
}

function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) throw new Error(`${name} must be finite.`);
}

export function layoutRepeatedProps(input: RepeatLayoutInput): RepeatLayout {
  finite(input.start.x, 'start.x');
  finite(input.start.z, 'start.z');
  finite(input.end.x, 'end.x');
  finite(input.end.z, 'end.z');
  finite(input.step, 'step');
  finite(input.originOffset, 'originOffset');
  if (input.step <= 0) throw new Error('step must be positive.');
  if (input.originOffset < 0)
    throw new Error('originOffset cannot be negative.');
  if (
    !Number.isInteger(input.maxCount) ||
    input.maxCount < 1 ||
    input.maxCount > MAX_ITEMS
  ) {
    throw new Error(`maxCount must be an integer between 1 and ${MAX_ITEMS}.`);
  }

  if (input.rotationY !== undefined) finite(input.rotationY, 'rotationY');
  const start = input.centerHex
    ? cubeToWorld(worldToCube(input.start, HEX_SIZE), HEX_SIZE)
    : input.start;
  const dx = input.end.x - start.x;
  const dz = input.end.z - start.z;
  const distance = Math.hypot(dx, dz);
  let ux = distance === 0 ? 1 : dx / distance;
  let uz = distance === 0 ? 0 : dz / distance;
  if (input.centerHex) {
    // The six neighbor directions of the pointy-top grid. Project the drag
    // onto the chosen line so sideways motion does not add extra copies.
    const angle =
      Math.round(Math.atan2(dz, dx) / (Math.PI / 3)) * (Math.PI / 3);
    ux = Math.cos(angle);
    uz = Math.sin(angle);
  }
  const length = input.centerHex ? dx * ux + dz * uz : distance;
  const rowYaw = Math.atan2(-uz, ux);
  const rotationY = input.rotationY ?? rowYaw;
  let step = input.step;
  if (input.edge) {
    if (!Number.isFinite(input.edge.gap) || input.edge.gap < 0)
      throw new Error('Invalid edge gap.');
    step = projectedSpan(input.edge, rotationY, rowYaw) + input.edge.gap;
  }
  const rawCount = Math.round(length / step) + (input.includeStart ? 1 : 0);
  if (!Number.isSafeInteger(rawCount))
    throw new Error('Repeat count is not safe.');
  const count = Math.max(1, rawCount);
  if (count > input.maxCount) {
    throw new Error(
      `Repeat run exceeds the remaining capacity of ${input.maxCount}.`
    );
  }
  const pointAt = (distance: number) => {
    const point = { x: start.x + ux * distance, z: start.z + uz * distance };
    return input.centerHex
      ? cubeToWorld(worldToCube(point, HEX_SIZE), HEX_SIZE)
      : point;
  };
  const transforms = Array.from({ length: count }, (_, index) => ({
    ...pointAt(input.originOffset + index * step),
    y: 0,
    rotationY,
  }));
  return {
    transforms,
    count,
    snappedEnd: pointAt((input.includeStart ? count - 1 : count) * step),
  };
}

export function addRepeatedProps(
  input: AddRepeatedPropsInput
): AddRepeatedPropsOutput {
  if (input.transforms.length < 1) {
    throw new Error('Repeat placement requires at least one transform.');
  }
  if (input.scene.items.length + input.transforms.length > MAX_ITEMS) {
    throw new Error(`Repeat run exceeds the scene capacity of ${MAX_ITEMS}.`);
  }
  let next = input.scene;
  const ids: string[] = [];
  for (const transform of input.transforms) {
    const id = input.idFactory();
    next = addProp(next, input.assetRef, transform, id);
    ids.push(id);
  }
  if (ids.length === 1) {
    return { scene: next, selectedIds: ids };
  }
  const groupId = input.idFactory();
  next = groupSelection(next, ids, groupId, input.label);
  return { scene: next, selectedIds: [groupId] };
}
