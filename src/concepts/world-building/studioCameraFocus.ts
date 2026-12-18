import * as THREE from 'three';
import type { OrbitControls } from 'three-stdlib';

/** OrbitControls owns inputs, damping and limits. On a navigation gesture only,
 * borrow Studio's existing pick surfaces for depth, never selection or edits. */
export function bindStudioCameraFocus(
  controls: OrbitControls,
  camera: THREE.PerspectiveCamera,
  canvas: HTMLCanvasElement,
  scene: THREE.Scene,
  record?: () => void
) {
  const caster = new THREE.Raycaster();
  const normalPan = controls.panSpeed;
  let orbit: { point: THREE.Vector3; offset: THREE.Vector3 } | undefined;
  const reset = () => {
    orbit = undefined;
    controls.panSpeed = normalPan;
  };
  const focus = (event: MouseEvent, rotating: boolean) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const pointer = new THREE.Vector2(
      (2 * (event.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (event.clientY - rect.top)) / rect.height
    );
    const direction = camera.getWorldDirection(new THREE.Vector3());
    caster.setFromCamera(pointer, camera);
    const picks: THREE.Object3D[] = [];
    // Actor selection uses a flat foot ring and the animated meshes opt out
    // of raycasting. At shallow angles use a camera-only standing capsule:
    // track the body's depth, not a distant floor behind the visible torso.
    const feet = new THREE.Vector3(),
      head = new THREE.Vector3(),
      closest = new THREE.Vector3();
    let actorDistance = Infinity;
    scene.traverseVisible((object) => {
      const tag = object.userData;
      if (tag.roomActorRef) {
        feet.setFromMatrixPosition(object.matrixWorld);
        head.copy(feet);
        feet.y += 0.3;
        head.y += 1.25;
        if (
          caster.ray.distanceSqToSegment(feet, head, closest) <= 0.35 ** 2 &&
          object.getObjectByProperty('isSkinnedMesh', true)
        ) {
          const distance = closest.distanceTo(camera.position);
          if (distance >= camera.near)
            actorDistance = Math.min(actorDistance, distance);
        }
      }
      if (
        tag.worldBuildingGround ||
        tag.worldBuildingInteractionId ||
        tag.roomActorId ||
        tag.worldWallId ||
        tag.studioDoorTarget
      )
        picks.push(object);
    });
    caster.near = camera.near;
    const hit = caster.intersectObjects(picks, false)[0];
    const point =
      actorDistance < (hit?.distance ?? Infinity)
        ? caster.ray.at(actorDistance, new THREE.Vector3())
        : hit?.point;
    if (!point) return;
    // Slide the pivot along the optical axis. Looking directly at the hit
    // instead would snap an off-centre subject to the middle on mouse-down.
    const depth = point.clone().sub(camera.position).dot(direction);
    if (depth < camera.near || depth > controls.maxDistance) return;
    controls.target
      .copy(camera.position)
      .addScaledVector(direction, Math.max(controls.minDistance, depth));
    if (rotating) {
      orbit = {
        point,
        offset: point
          .clone()
          .sub(controls.target)
          .applyQuaternion(camera.quaternion.clone().invert()),
      };
    }
  };
  const follow = () => {
    if (!orbit) return;
    // Preserve the picked point's camera-space offset through every damped
    // rotation. Translate eye and target together, never change the angle.
    const delta = orbit.point
      .clone()
      .sub(orbit.offset.clone().applyQuaternion(camera.quaternion))
      .sub(controls.target);
    controls.target.add(delta);
    camera.position.add(delta);
    camera.updateMatrixWorld();
    record?.();
  };
  const wheel = (event: WheelEvent) => {
    if (!controls.enabled || !controls.enableZoom) return;
    reset();
    if (event.deltaY < 0) focus(event, false);
  };
  const down = (event: PointerEvent) => {
    reset();
    if (
      !controls.enabled ||
      event.button !== 1 ||
      event.pointerType === 'touch'
    )
      return;
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      // Preserve the old four-unit working distance's pan travel even at
      // tabletop scale. No change to the zoom or normal overview sensitivity.
      controls.panSpeed =
        normalPan *
        Math.max(1, 4 / camera.position.distanceTo(controls.target));
    } else if (controls.enableRotate) focus(event, true);
  };
  canvas.addEventListener('wheel', wheel, { capture: true, passive: true });
  canvas.addEventListener('pointerdown', down, true);
  controls.addEventListener('change', follow);
  return {
    reset,
    dispose() {
      reset();
      canvas.removeEventListener('wheel', wheel, true);
      canvas.removeEventListener('pointerdown', down, true);
      controls.removeEventListener('change', follow);
    },
  };
}
