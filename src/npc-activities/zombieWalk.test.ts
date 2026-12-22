import {
  AnimationClip,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  type KeyframeTrack,
} from 'three';
import { expect, it } from 'vitest';
import { zombieWalkClips } from './zombieWalk';

const axis = new Vector3(0, 0, 1);
const q = (angle: number) => new Quaternion().setFromAxisAngle(axis, angle);
const names = [
  'clavicle_l',
  'clavicle_r',
  'UpperArm_L',
  'UpperArm_R',
  'lowerarm_l',
  'lowerarm_r',
  'Hand_L',
  'Hand_R',
];
function tracks(offset: number, cubic = false) {
  return names.map((name, i) => {
    const keys = [-0.14, 0.14].flatMap((a) => {
      const key = q(offset + a + i * 0.02).toArray();
      return cubic ? [0, 0, 0, 0, ...key, 0, 0, 0, 2] : key;
    });
    return new QuaternionKeyframeTrack(name + '.quaternion', [0, 1], keys);
  });
}
const clip = (name: string, keys: KeyframeTrack[]) =>
  new AnimationClip(name, 1, keys);
it.each([false, true])(
  'restores both shoulder chains without losing arm swing or changing stride (cubic %s)',
  (cubic) => {
    const idle = clip('Zombie_Idle_Stagger', tracks(0));
    const leg = new QuaternionKeyframeTrack(
      'Thigh_L.quaternion',
      [0, 1],
      [...q(0).toArray(), ...q(0.3).toArray()]
    );
    const walk = clip('Walk_Forward', [...tracks(2, cubic), leg]);
    const input = [walk, idle];
    const original = walk.tracks.map((t) => t.values.slice());
    const result = zombieWalkClips(input);
    expect(result[1]).toBe(idle);
    expect(result[0]!.tracks.at(-1)).toBe(leg);
    for (const [i, track] of result[0]!.tracks.slice(0, 8).entries()) {
      expect(track.times).toEqual(walk.tracks[i]!.times);
      for (const frame of [0, 1]) {
        const value = new Quaternion().fromArray(
          track.values,
          frame * track.getValueSize() + (cubic ? 4 : 0)
        );
        expect(
          Math.abs(value.dot(q((frame ? 0.14 : -0.14) + i * 0.02)))
        ).toBeCloseTo(1, 5);
      }
      if (cubic) {
        expect(Array.from(track.values.slice(0, 4))).toEqual([0, 0, 0, 0]);
        expect(
          new Quaternion().fromArray(track.values, 8).length()
        ).toBeCloseTo(2);
      }
    }
    expect(walk.tracks.map((t) => t.values)).toEqual(original);
    expect(zombieWalkClips(result)).toBe(result);
  }
);
it('does not change unrelated, incomplete or already aligned clips', () => {
  const idle = clip('Zombie_Idle_Stagger', tracks(0));
  const walk = clip('Walk_Forward', tracks(2));
  for (const clips of [
    [walk],
    [clip('Idle_Relaxed', tracks(0)), walk],
    [idle, clip('Walk_Forward', tracks(0.1))],
    [idle, clip('Walk_Forward', tracks(2).slice(0, 7))],
  ])
    expect(zombieWalkClips(clips)).toBe(clips);
});
