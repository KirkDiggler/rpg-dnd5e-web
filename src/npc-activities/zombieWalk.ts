import { AnimationClip, Quaternion, type KeyframeTrack } from 'three';

const armTracks = [
  'clavicle_l',
  'clavicle_r',
  'UpperArm_L',
  'UpperArm_R',
  'lowerarm_l',
  'lowerarm_r',
  'Hand_L',
  'Hand_R',
].map((name) => `${name}.quaternion`);

/** Average key rotations in one quaternion hemisphere. GLTF cubic samples
 * sandwich the actual rotation between two (non-unit) derivative vectors. */
function center(track: KeyframeTrack) {
  const stride = track.getValueSize();
  if (stride !== 4 && stride !== 12) return;
  const first = stride === 12 ? 4 : 0;
  const anchor = new Quaternion().fromArray(track.values, first);
  const sum = new Quaternion(0, 0, 0, 0);
  const q = new Quaternion();
  for (let i = first; i < track.values.length; i += stride) {
    q.fromArray(track.values, i);
    const sign = q.dot(anchor) < 0 ? -1 : 1;
    sum.set(
      sum.x + sign * q.x,
      sum.y + sign * q.y,
      sum.z + sign * q.z,
      sum.w + sign * q.w
    );
  }
  return sum.normalize();
}

/** The zombie walk was baked with both clavicles turned inward by over
 * 90 degrees. Recenter the chain on this body's stagger without replacing
 * the actual swing. The loader owns the original tracks; never mutate them. */
export function zombieWalkClips(clips: AnimationClip[]): AnimationClip[] {
  const idle = clips.find((c) => c.name === 'Zombie_Idle_Stagger');
  const walk = clips.find((c) => c.name === 'Walk_Forward');
  if (!idle || !walk) return clips;
  const corrections = new Map<string, Quaternion>();
  for (const name of armTracks) {
    const rest = idle.tracks.find((t) => t.name === name);
    const motion = walk.tracks.find((t) => t.name === name);
    if (!rest || !motion) return clips;
    const from = center(motion),
      to = center(rest);
    if (!from || !to) return clips;
    if (name.startsWith('clavicle_') && from.angleTo(to) < Math.PI / 2)
      return clips;
    corrections.set(name, to.multiply(from.invert()));
  }
  const tracks = walk.tracks.map((track) => {
    const offset = corrections.get(track.name);
    if (!offset) return track;
    const corrected = track.clone();
    const q = new Quaternion();
    // A fixed left multiplication is linear in all four components. Apply it
    // to the cubic tangents too, preserving their magnitudes and interpolation.
    for (let i = 0; i < track.values.length; i += 4) {
      q.fromArray(track.values, i)
        .premultiply(offset)
        .toArray(corrected.values, i);
    }
    return corrected;
  });
  const corrected = new AnimationClip(
    walk.name,
    walk.duration,
    tracks,
    walk.blendMode
  );
  return clips.map((clip) => (clip === walk ? corrected : clip));
}
