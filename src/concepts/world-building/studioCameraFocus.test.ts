// @vitest-environment jsdom
import * as THREE from 'three';
import { OrbitControls } from 'three-stdlib';
import { afterEach, describe, expect, it } from 'vitest';
import { bindStudioCameraFocus } from './studioCameraFocus';

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});
function fixture() {
  const canvas = document.createElement('canvas');
  canvas.releasePointerCapture = () => {};
  Object.defineProperty(canvas, 'clientHeight', { value: 600 });
  canvas.getBoundingClientRect = () => new DOMRect(100, 50, 800, 600);
  const camera = new THREE.PerspectiveCamera(48, 4 / 3, 0.1, 200);
  camera.position.set(0, 0, 10);
  const controls = new OrbitControls(camera, canvas);
  controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
  controls.zoomToCursor = true;
  controls.minDistance = 0.75;
  controls.maxDistance = 100;
  controls.target.set(0, 0, 9.25);
  controls.update();
  camera.updateMatrixWorld();
  const scene = new THREE.Scene();
  const surface = (z: number, tags: Record<string, unknown>) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshBasicMaterial()
    );
    mesh.position.z = z;
    mesh.userData = tags;
    scene.add(mesh);
    mesh.updateMatrixWorld();
    return mesh;
  };
  const focus = bindStudioCameraFocus(controls, camera, canvas, scene);
  const wheel = (x = 500, deltaY = -100) =>
    canvas.dispatchEvent(
      new WheelEvent('wheel', {
        clientX: x,
        clientY: 350,
        deltaY,
        cancelable: true,
      })
    );
  const drag = (x: number, shiftKey = false, delta = 60) => {
    const opts = { clientY: 350, button: 1, shiftKey };
    canvas.dispatchEvent(
      new MouseEvent('pointerdown', { ...opts, clientX: x })
    );
    document.dispatchEvent(
      new MouseEvent('pointermove', { ...opts, clientX: x + delta })
    );
    document.dispatchEvent(
      new MouseEvent('pointerup', { ...opts, clientX: x + delta })
    );
    camera.updateMatrixWorld();
  };
  cleanups.push(() => {
    focus.dispose();
    controls.dispose();
  });
  return { camera, controls, canvas, scene, focus, surface, wheel, drag };
}

describe('Studio camera focus', () => {
  it('zooms toward the pointed actor beyond a stranded pivot, ignoring helpers and the floor behind it', () => {
    const { camera, controls, surface, wheel } = fixture();
    surface(-10, { worldBuildingGround: true });
    surface(0, { roomActorId: 'noble' });
    surface(7, {});
    const anchor = new THREE.Vector3(0.4, 0, 0).unproject(camera);
    anchor
      .sub(camera.position)
      .multiplyScalar(-10 / anchor.z)
      .add(camera.position);
    wheel(660);
    camera.updateMatrixWorld();
    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(9.5);
    expect(camera.position.x).toBeGreaterThan(0);
    expect(anchor.clone().project(camera).x).toBeCloseTo(0.4);
    wheel(660, 100);
    camera.updateMatrixWorld();
    expect(camera.position.z).toBeGreaterThan(9.9);
  });
  it('uses the actor body at eye level even when the foot ring misses, but respects nearer walls', () => {
    const { scene, controls, camera, surface, wheel } = fixture();
    const actor = new THREE.Group();
    actor.userData = {
      roomActorId: 'noble',
      roomActorRef: 'dnd5e:monsters:noble',
    };
    actor.position.set(0, -1, 0);
    scene.add(actor);
    actor.updateMatrixWorld();
    surface(-10, { worldBuildingGround: true });
    // An unavailable appearance has only the foot ring, not an invisible torso.
    wheel();
    expect(controls.target.z).toBeCloseTo(-10);
    actor.add(new THREE.SkinnedMesh());
    wheel();
    expect(controls.target.z).toBeCloseTo(0);
    surface(5, { worldWallId: 'wall' });
    wheel();
    expect(controls.target.z).toBeCloseTo(5);
    expect(camera.position.z).toBeGreaterThan(5);
  });
  it('orbits around an off-axis prop without centering it, including damping, and releases on frame reset', () => {
    const { camera, controls, surface, drag, focus } = fixture();
    surface(0, { worldBuildingInteractionId: 'table' });
    controls.enableDamping = true;
    const anchor = new THREE.Vector3(
      10 * 0.4 * camera.aspect * Math.tan(THREE.MathUtils.degToRad(24)),
      0,
      0
    );
    const distance = anchor.distanceTo(camera.position);
    drag(660);
    for (let i = 0; i < 80; i++) controls.update();
    camera.updateMatrixWorld();
    expect(anchor.clone().project(camera).x).toBeCloseTo(0.4, 5);
    expect(camera.position.distanceTo(anchor)).toBeCloseTo(distance, 5);
    expect(Math.abs(camera.position.x)).toBeGreaterThan(4);
    focus.reset();
    controls.target.set(0, 0, 0);
    camera.position.set(0, 0, 30);
    controls.enableDamping = false;
    controls.update();
    expect(controls.target.length()).toBe(0);
  });
  it('restores normal pan travel up close without changing zoom or moving on a click', () => {
    const { camera, controls, surface, drag } = fixture();
    surface(0, { worldBuildingGround: true });
    drag(500, true, 0);
    expect(
      camera.position.distanceTo(new THREE.Vector3(0, 0, 10))
    ).toBeLessThan(1e-9);
    drag(500, true);
    expect(Math.abs(camera.position.x)).toBeCloseTo(
      (2 * 4 * Math.tan(THREE.MathUtils.degToRad(24)) * 60) / 600
    );
    expect(camera.position.distanceTo(controls.target)).toBeCloseTo(0.75);
  });
  it('leaves empty space, disabled controls and disposed canvases alone', () => {
    const { camera, controls, surface, wheel, focus } = fixture();
    wheel();
    expect(controls.target.z).toBeCloseTo(9.25);
    surface(0, { worldBuildingGround: true });
    controls.enabled = false;
    wheel();
    expect(controls.target.z).toBeCloseTo(9.25);
    controls.enabled = true;
    focus.dispose();
    wheel();
    expect(camera.position.z).toBeCloseTo(10);
  });
});
