import * as THREE from 'three';
import { expect, it } from 'vitest';
import { playerDownedPose } from './playerDownedPose';

it('holds the relaxed sample face up, grounded and centered before facing and display scale', () => {
  const body = new THREE.Group();
  const part = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 0.4));
  part.name = 'Torso';
  body.add(part);
  const clip = new THREE.AnimationClip('Idle_Relaxed', 1, [
    new THREE.VectorKeyframeTrack('Torso.position', [0, 1], [1, 2, 3, 4, 5, 6]),
  ]);
  const posed = playerDownedPose(body, [clip]);
  const bounds = new THREE.Box3().setFromObject(posed, true);
  expect(part.position.toArray()).toEqual([1, 2, 3]);
  expect(part.getWorldDirection(new THREE.Vector3()).y).toBeCloseTo(1);
  expect(bounds.min.y).toBeCloseTo(0);
  expect(bounds.min.z).toBeCloseTo(-1);
  expect(bounds.max.z).toBeCloseTo(1);
  expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(0);
});
