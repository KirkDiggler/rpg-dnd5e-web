import { Box3, Group } from 'three';

export const appearanceCamera = {
  position: [0, 0, 3] as [number, number, number],
  fov: 28,
};

/** Fit the display group, not the rig or the user's orbit camera. */
export function frameAppearance(group: Group) {
  group.scale.setScalar(1);
  group.position.set(0, 0, 0);
  group.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(group, true);
  const height = bounds.max.y - bounds.min.y;
  if (!(height > 0)) return;
  const visibleHeight =
    2 *
    appearanceCamera.position[2] *
    Math.tan((appearanceCamera.fov * Math.PI) / 360);
  const scale = (visibleHeight * 0.82) / height;
  group.scale.setScalar(scale);
  group.position.y = (-scale * (bounds.min.y + bounds.max.y)) / 2;
}
