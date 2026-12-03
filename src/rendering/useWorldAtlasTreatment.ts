import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { ResolvedWorldAtlasMaterials } from './worldAtlasCatalog';
import type { WorldAtlasMaterialsInput } from './worldAtlasMaterials';

export type WorldAtlasTreatment = Pick<
  WorldAtlasMaterialsInput,
  'glbSha256' | 'binding' | 'selections'
>;

/** Resource loading only. The model's existing material owner applies/disposes
 * this treatment; neither renderer gets a second material writer or store. */
export function useWorldAtlasTreatment(input: {
  resolved: ResolvedWorldAtlasMaterials;
  glbSha256: string;
}): WorldAtlasTreatment {
  const { resolved, glbSha256 } = input;
  const textures = useLoader(
    THREE.TextureLoader,
    resolved.plans.map((plan) => plan.material.baseColor.url)
  );
  const planKey = JSON.stringify(resolved.plans);
  const textureKey = textures.map((texture) => texture.uuid).join(',');
  return useMemo(
    () => ({
      glbSha256,
      binding: resolved.binding,
      selections: (JSON.parse(planKey) as typeof resolved.plans).map(
        (plan, i) => ({ ...plan, texture: textures[i] })
      ),
    }),
    // Values and texture UUIDs, not freshly allocated plan arrays, own changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [glbSha256, resolved.binding, planKey, textureKey]
  );
}
