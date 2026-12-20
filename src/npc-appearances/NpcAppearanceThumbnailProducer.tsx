import { ClassCharacterModel } from '@/components/hex-grid/ClassCharacterModel';
import {
  ThumbnailRenderer,
  type ThumbnailRendererProps,
} from '@/compositions/CompositionThumbnailRenderer';
import type { GeneratedNpcAppearance } from '@/generated/npcAppearanceCatalog';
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
      {head ? (
        <group scale={2.7} position={[0, -2.55, 0]}>
          {model}
        </group>
      ) : (
        model
      )}
    </ThumbnailRenderer>
  );
}
