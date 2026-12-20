import { defaultDialValues } from '@/feel/dials';
import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ClearanceProp, PlayerClearance } from './playerClearance';

function fixture(
  camera: T.Camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.01, 60)
) {
  const view = new PlayerClearance();
  const actor = new T.Group();
  camera.position.set(0, 1, 10);
  camera.lookAt(0, 1, 0);
  const dials = defaultDialValues();
  const frame = (dt = 0.05) => view.advance(camera, actor, dt, dials);
  const settle = () => {
    for (let i = 0; i < 12; i++) frame();
  };
  const add = (x: number, z: number, width = 1) => {
    const mesh = new T.Mesh(
      new T.BoxGeometry(width, 4, 1),
      new T.MeshStandardMaterial()
    );
    mesh.position.set(x, 1, z);
    const prop = new ClearanceProp('stone');
    const remove = view.register(prop, [mesh]);
    return { mesh, prop, remove };
  };
  return { view, actor, dials, frame, settle, add };
}

describe('clearance from the camera to the moving local figure', () => {
  it.each([
    new T.OrthographicCamera(-5, 5, 5, -5, 0.01, 60),
    new T.PerspectiveCamera(50, 1, 0.01, 60),
  ])(
    'cuts multiple intervening objects, never the background or an adjacent prop ($type)',
    (camera) => {
      const { add, settle, actor } = fixture(camera);
      const front = add(0, 4),
        near = add(0, 2),
        behind = add(0, -3),
        adjacent = add(2, 4);
      front.mesh.raycast = () => {}; // input policy must not hide a visual occluder
      settle();
      expect([front, near, behind, adjacent].map((p) => p.prop.body.z)).toEqual(
        [0.66, 0.66, 0, 0]
      );
      expect(front.prop.feet.toArray()).toEqual([0, 0.18 - 1, -10]);
      expect(front.prop.head.toArray()).toEqual([0, 1.51 - 1, -10]);
      camera.position.z = -10;
      camera.lookAt(0, 1, 0);
      settle();
      expect([front, near, behind].map((p) => p.prop.body.z)).toEqual([
        0, 0, 0.66,
      ]);
      actor.position.x = 4;
      settle();
      expect(behind.prop.body.z).toBe(0);
    }
  );
  it('keeps the retiring local window on the moving figure during an orbit without testing new hits', () => {
    const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.01, 60);
    const { actor, dials, add, settle, frame } = fixture(camera);
    const { prop } = add(0, 4);
    settle();
    dials.propCut = 'off';
    camera.position.set(10, 1, 0);
    camera.lookAt(0, 1, 0);
    actor.position.set(1, 0, 2);
    const spy = vi.spyOn(T.Mesh.prototype, 'raycast');
    try {
      expect(frame(0.016)).toBe(true);
      expect(prop.body.z).toBeGreaterThan(0);
      expect(prop.feet.x).toBeCloseTo(-2);
      expect(prop.feet.z).toBeCloseTo(-9);
      expect(prop.head.x).toBeCloseTo(-2);
      expect(prop.head.z).toBeCloseTo(-9);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
  it('uses the mesh, not just the bounding box, excludes hidden geometry and respects the shoulder', () => {
    const { add, settle } = fixture();
    const gap = add(0, 4),
      hidden = add(0, 5),
      shoulder = add(0.28, 3, 0.08);
    gap.mesh.geometry.translate(4, 0, 0);
    gap.mesh.geometry.boundingBox = new T.Box3(
      new T.Vector3(-6, -3, -1),
      new T.Vector3(6, 3, 1)
    );
    const parent = new T.Group();
    parent.visible = false;
    parent.add(hidden.mesh);
    settle();
    expect(gap.prop.body.z).toBe(0);
    expect(hidden.prop.body.z).toBe(0);
    expect(shoulder.prop.body.z).toBe(0.66);
  });
  it('bounds fade time, switches modes, restores on Off and sleeps when settled', () => {
    const { frame, settle, add, dials } = fixture();
    const { prop } = add(0, 3);
    expect(frame(10)).toBe(true);
    expect(prop.body.z).toBeCloseTo((0.66 * 0.05) / 0.28);
    settle();
    expect(frame()).toBe(false);
    expect(prop.body.toArray()).toEqual([1.51, 0.66, 0.66, 0]);
    dials.propCut = 'whole';
    dials.propTransparency = 0.45;
    frame();
    expect(prop.body.w).toBe(1);
    expect(prop.body.z).toBe(0.45);
    dials.propCut = 'off';
    expect(frame()).toBe(true);
    expect(prop.body.w).toBe(1); // restore the whole prop, don't snap to a window
    expect(prop.body.z).toBeCloseTo(0.45 * (1 - 0.05 / 0.3));
    settle();
    expect(frame()).toBe(false);
    expect(prop.body.z).toBe(0);
  });
  it('reuses static world bounds across camera movement and refreshes them on a new pose', () => {
    const { view, add, frame, settle, actor } = fixture();
    const { mesh, prop } = add(0, 4);
    settle();
    const spy = vi.spyOn(mesh, 'updateWorldMatrix');
    try {
      actor.position.x = 3;
      settle();
      expect(prop.body.z).toBe(0);
      expect(spy).not.toHaveBeenCalled();
      mesh.position.x = 3;
      view.invalidatePose(prop);
      frame();
      expect(spy).toHaveBeenCalled();
      settle();
      expect(prop.body.z).toBe(0.66);
    } finally {
      spy.mockRestore();
    }
  });
  it('invalidates cached hits on registration, not on idle frames, and clears stale bindings', () => {
    const { view, add, frame, settle, actor, dials } = fixture();
    frame();
    const { remove, prop } = add(0, 5);
    settle();
    expect(prop.body.z).toBe(0.66);
    const spy = vi.spyOn(T.Mesh.prototype, 'raycast');
    try {
      frame();
      expect(spy).not.toHaveBeenCalled();
      actor.position.x = 0.1;
      frame();
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
    view.advance(new T.OrthographicCamera(), null, 0.1, dials);
    expect(prop.body.z).toBe(0);
    settle();
    expect(prop.body.z).toBe(0.66);
    remove();
    expect(prop.body.z).toBe(0);
    expect(frame()).toBe(false);
  });
});
