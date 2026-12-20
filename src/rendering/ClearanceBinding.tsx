import { useDialValues } from '@/feel/dialStore';
import { useFrame, useThree } from '@react-three/fiber';
import {
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
  type RefObject,
} from 'react';
import * as T from 'three';
import { ClearanceProp, PlayerClearance } from './playerClearance';

import { ClearanceBinding, ClearanceView } from './clearanceMaterial';

/** Subscribe after the local movement driver. The target is the rendered
 * figure (including walking drift), not its destination or a selected unit. */
export function ClearanceFrames({
  view,
  figure,
}: {
  view: PlayerClearance;
  figure: RefObject<T.Group | null>;
}) {
  const values = useDialValues();
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, values]);
  useFrame(({ camera }, dt) => {
    if (view.advance(camera, figure.current, dt, values)) invalidate();
  });
  return null;
}

export function PlacedProp({
  asset,
  remembered,
  door,
  x,
  y,
  z,
  rotation,
  children,
}: {
  asset: string;
  remembered: boolean;
  door: boolean;
  x: number;
  y: number;
  z: number;
  rotation: number;
  children: ReactNode;
}) {
  const view = useContext(ClearanceView);
  const binding = useMemo(
    () =>
      view && !remembered && !door
        ? { view, prop: new ClearanceProp(asset) }
        : null,
    [view, remembered, door, asset]
  );
  useEffect(() => {
    binding?.view.invalidatePose(binding.prop);
  }, [binding, x, y, z, rotation]);
  return (
    <ClearanceBinding.Provider value={binding}>
      {children}
    </ClearanceBinding.Provider>
  );
}
