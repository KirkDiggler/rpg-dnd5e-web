import { snapWallEndpoint, snapWallPoint } from './structuralWallEditing';
import type { StructuralWall } from './structuralWalls';
import type { WorldPoint } from './types';
import {
  constrainWallPoint,
  pointOnWallAxis,
  type WallAngleReference,
} from './wallAngleConstraint';
export type WallConstraint = {
  anchor: WorldPoint;
  reference: WallAngleReference;
};
/** Twelve screen pixels in either projection. Corners outrank hex targets; neither can break the active axis. */
export function snapEndpoint(
  point: WorldPoint,
  editing: { snapEnabled: boolean; endpointSnapEnabled: boolean },
  walls: readonly StructuralWall[],
  scale: number,
  excludedWallId?: string,
  constraint?: WallConstraint
) {
  const constrained = constraint
    ? constrainWallPoint({ ...constraint, point })
    : undefined;
  const desired = constrained?.point ?? point;
  const accept =
    constraint && constrained
      ? (candidate: WorldPoint) =>
          pointOnWallAxis({
            anchor: constraint.anchor,
            point: candidate,
            direction: constrained.direction,
          })
      : undefined;
  const endpoint = snapWallEndpoint({
    point: desired,
    enabled: editing.endpointSnapEnabled,
    walls,
    excludedWallId,
    radius: 12 / scale,
    accept,
  });
  if (endpoint.snapped)
    return {
      ...endpoint,
      joined: true,
      joinedWallId: endpoint.target?.wallId,
      feedback: constrained
        ? `Joined endpoint · ${constrained.feedback}`
        : undefined,
    };
  const grid = snapWallPoint({ point: desired, enabled: editing.snapEnabled });
  const allowed = !accept || accept(grid.point);
  return {
    ...(allowed ? grid : { point: desired, snapped: false }),
    joined: false,
    joinedWallId: undefined,
    feedback: constrained
      ? `${constrained.feedback}${grid.snapped && allowed ? ' · hex snapped' : ''}`
      : undefined,
  };
}
