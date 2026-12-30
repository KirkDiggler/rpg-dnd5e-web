import { BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { appearanceCamera, frameAppearance } from './appearanceFrame';

it.each([0.66, 1.3, 1.65])(
  'centers a %s tall body at a readable size without clipping either end',
  (height) => {
    const frame = new Group();
    const body = new Mesh(new BoxGeometry(0.4, height, 0.24));
    body.position.y = height / 2 + 0.03;
    frame.add(body);
    const camera = new PerspectiveCamera(appearanceCamera.fov, 1);
    camera.position.set(...appearanceCamera.position);
    camera.updateMatrixWorld();
    for (let pass = 0; pass < 2; pass++) {
      frameAppearance(frame);
      const project = (y: number) =>
        body.localToWorld(new Vector3(0, y, 0.12)).project(camera).y;
      expect(project(height / 2)).toBeGreaterThan(0.76);
      expect(project(height / 2)).toBeLessThan(0.96);
      expect(project(-height / 2)).toBeCloseTo(-project(height / 2));
    }
  }
);
