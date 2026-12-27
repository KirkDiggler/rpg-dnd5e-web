import {
  AnimationMixer,
  Box3,
  Group,
  Vector3,
  type AnimationClip,
  type Object3D,
} from 'three';

/** Only called on a private modular body clone, before sockets and scene transforms. */
export function playerDownedPose(
  body: Object3D,
  clips: readonly AnimationClip[]
) {
  const idle = clips.find((clip) => clip.name === 'Idle_Relaxed');
  if (idle) {
    // Sample once. Stopping the action would restore the T-pose; the sampler
    // is never registered with the render loop and can be collected now.
    const sampler = new AnimationMixer(body);
    sampler.clipAction(idle).play();
    sampler.update(0);
  }
  // Keep the bone hierarchy intact for hair and weapon attachments. Three's
  // precise bounds sample skinned vertices rather than the bind-pose box.
  const rest = new Group();
  rest.add(body);
  rest.rotation.x = -Math.PI / 2;
  rest.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(rest, true);
  if (!bounds.isEmpty()) {
    const center = bounds.getCenter(new Vector3());
    rest.position.set(-center.x, -bounds.min.y, -center.z);
  }
  // The outer root owns the normal facing and display scale.
  return new Group().add(rest);
}
