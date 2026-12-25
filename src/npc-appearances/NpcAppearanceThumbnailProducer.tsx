import { ClassCharacterModel } from '@/components/hex-grid/ClassCharacterModel';
import {
  ThumbnailRenderer,
  type ThumbnailRendererProps,
} from '@/compositions/CompositionThumbnailRenderer';
import {
  VILLAGE,
  type GeneratedNpcAppearance,
} from '@/generated/npcAppearanceCatalog';
import { SYNTY_SCALE } from '@/rendering/calibrationConstants';
import { npcAppearanceThumbnailKey } from './npcAppearanceThumbnailKey';

export interface NpcAppearanceThumbnailProducerProps extends Omit<
  ThumbnailRendererProps,
  'children' | 'fitBounds' | 'requestKey'
> {
  appearance: GeneratedNpcAppearance;
  head?: boolean;
}

/** Captures one exact standing appearance through the shared serial thumbnail
 * surface and the production skeleton-safe character model. The caller can
 * cache the completed image under the callback's exact request key. */
export function NpcAppearanceThumbnailProducer({
  appearance,
  head = false,
  ...captureProps
}: NpcAppearanceThumbnailProducerProps) {
  const family = head ? VILLAGE.realms.family(appearance.assetRef) : undefined;
  // First idle sample, in model space. Both rigs crouch forward, but the
  // larger War Camp heads sit lower and farther out than Dungeon goblins.
  const pivot = family?.warcampGoblin
    ? ([-0.13, 1.15, 0.567] as const)
    : family?.dungeonGoblin
      ? ([-0.114, 1.245, 0.426] as const)
      : undefined;
  const model = (
    <ClassCharacterModel
      url={appearance.standingUrl}
      {...(appearance.standingUrl.includes('/npcs/looks/')
        ? { npcAppearanceRef: appearance.assetRef }
        : {})}
      facingRotation={0}
      isMoving={false}
      thumbnailPose
      isDownedVariant={false}
    />
  );
  return (
    <ThumbnailRenderer
      {...captureProps}
      requestKey={npcAppearanceThumbnailKey(appearance, head)}
      fitBounds={false}
    >
      {pivot ? (
        <group
          position={[0, 0.7, 0]}
          rotation={[-0.39, 0.26, 0, 'YXZ']}
          scale={3.8}
        >
          <group
            position={[
              -pivot[0] * SYNTY_SCALE,
              -pivot[1] * SYNTY_SCALE,
              -pivot[2] * SYNTY_SCALE,
            ]}
          >
            {model}
          </group>
        </group>
      ) : head ? (
        <group scale={2.7} position={[0, -2.55, 0]}>
          {model}
        </group>
      ) : (
        model
      )}
    </ThumbnailRenderer>
  );
}
