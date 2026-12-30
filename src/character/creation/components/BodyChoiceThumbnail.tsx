import { resolveCharacterCustomizationModel } from '@/character/customization/characterCustomization';
import { resolveHairPresentation } from '@/character/customization/hairCustomization';
import { resolveOutfitPresentation } from '@/character/customization/outfitCustomization';
import { ClassCharacterModel } from '@/components/hex-grid/ClassCharacterModel';
import { SYNTY_GLB_FORWARD_OFFSET } from '@/components/hex-grid/facing';
import type { Appearance } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/v1alpha1/character_pb';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { appearanceCamera } from './appearanceFrame';
import { AppearanceFrame } from './FramedBody';

export function BodyChoiceThumbnail({
  raceRefId,
  classRefId,
  appearance,
}: {
  raceRefId?: string;
  classRefId?: string;
  appearance: Appearance;
}) {
  const model = resolveCharacterCustomizationModel(
    raceRefId,
    classRefId,
    appearance.bodyRef
  );
  const accessories = resolveHairPresentation({
    raceRefId,
    classRefId,
    customization: appearance,
  }).accessories;
  const resolution = resolveOutfitPresentation({
    classRefId,
    customization: appearance,
  });
  const outfit = 'presentation' in resolution ? undefined : resolution;
  if (!model) return null;
  return (
    <Canvas frameloop="demand" camera={appearanceCamera}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[4, 6, 4]} intensity={1.4} />
      <Suspense fallback={null}>
        <AppearanceFrame key={model.url}>
          <ClassCharacterModel
            url={model.url}
            facingRotation={SYNTY_GLB_FORWARD_OFFSET}
            accessories={accessories}
            outfit={outfit}
            thumbnailPose
          />
        </AppearanceFrame>
      </Suspense>
    </Canvas>
  );
}
