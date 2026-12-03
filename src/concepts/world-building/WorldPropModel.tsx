import {
  PropModel,
  type PropModelBounds,
} from '@/components/hex-grid/PropModel';
import {
  WorldAssetModel,
  type WorldAssetModelDiagnostic,
  type WorldAssetModelProps,
} from '@/components/hex-grid/WorldAssetModel';
import type { PlainWallFit } from '@/rendering/plainWallFit';
import type { RegionLightingMaterialBinding } from '@/rendering/regionLightingMaterials';
import type { WorldSurfaceSelection } from '@/rendering/worldSurfaceMaterials';
import type { WorldBuildingCatalogEntry } from './catalog';

export interface WorldPropModelProps {
  entry: WorldBuildingCatalogEntry;
  materialOverrides?: WorldAssetModelProps['materialOverrides'];
  materialChannels?: WorldAssetModelProps['materialChannels'];
  position: [number, number, number];
  rotationY: number;
  heightScale?: number;
  targetHeight?: number;
  remembered?: boolean;
  /** The remembered multiply tint for a generated asset (default
   * `REMEMBERED_TINT`); structural surfaces pass `REMEMBERED_SURFACE_TINT`. */
  rememberedTint?: WorldAssetModelProps['rememberedTint'];
  visualLighting?: RegionLightingMaterialBinding;
  plainWallFit?: PlainWallFit;
  wallOpeningFit?: WorldAssetModelProps['wallOpeningFit'];
  surfaceSelections?: readonly WorldSurfaceSelection[];
  surfacePlans?: WorldAssetModelProps['surfacePlans'];
  surfaceProvider?: WorldAssetModelProps['surfaceProvider'];
  /** A door item's live state: TRUE swings every declared group open. Absent
   * for a prop that is not a door, and for a door whose state the caller does
   * not hold — both render the asset's authored rest pose. */
  open?: boolean;
  hideDoorLeaves?: boolean;
  /** Fires when a door item is clicked. The caller owns the affordance,
   * because it is the caller that knows who acts and what the door's state
   * is; this leaf only reports that the door was hit. */
  onDoorClick?: () => void;
  onBoundsMeasured?: (bounds: PropModelBounds) => void;
  onGeneratedDiagnostic?: (diagnostic: WorldAssetModelDiagnostic) => void;
}

/**
 * The shared visual leaf for validated World Building catalog entries.
 * Callers retain ownership of lookup failure and loading/error presentation.
 */
export function WorldPropModel({
  entry,
  materialOverrides,
  materialChannels,
  position,
  rotationY,
  heightScale = 1,
  targetHeight,
  remembered = false,
  rememberedTint,
  visualLighting,
  plainWallFit,
  wallOpeningFit,
  surfaceSelections,
  surfacePlans,
  surfaceProvider,
  open,
  hideDoorLeaves,
  onDoorClick,
  onBoundsMeasured,
  onGeneratedDiagnostic,
}: WorldPropModelProps) {
  if (materialChannels?.length && entry.source !== 'generated')
    throw Error(
      'Material channels require a provider-enrolled generated asset.'
    );
  if (
    (surfaceSelections?.length || surfacePlans?.length) &&
    entry.source !== 'generated'
  )
    throw new Error(
      'World surface selection requires a provider-enrolled asset.'
    );
  // `open`/`onDoorClick` reach the generated branch only: a door is a
  // promoted exact asset carrying `roles`, so a legacy variant has no named
  // leaf to swing and no door-ness to be clicked.
  return entry.source === 'generated' ? (
    <WorldAssetModel
      assetRef={entry.ref}
      materialOverrides={materialOverrides}
      materialChannels={materialChannels}
      plainWallFit={plainWallFit}
      wallOpeningFit={wallOpeningFit}
      surfaceSelections={surfaceSelections}
      surfacePlans={surfacePlans}
      surfaceProvider={surfaceProvider}
      remembered={remembered}
      rememberedTint={rememberedTint}
      visualLighting={visualLighting}
      position={position}
      rotationY={rotationY}
      heightScale={heightScale}
      targetHeight={targetHeight}
      open={open}
      hideDoorLeaves={hideDoorLeaves}
      onDoorClick={onDoorClick}
      onDiagnostic={onGeneratedDiagnostic}
      onBoundsMeasured={onBoundsMeasured}
    />
  ) : (
    <PropModel
      variant={entry.variant}
      assetRef={entry.ref}
      materialOverrides={materialOverrides}
      remembered={remembered}
      visualLighting={visualLighting}
      position={position}
      rotationY={rotationY}
      anchor="bounds-floor-center"
      heightScale={heightScale}
      targetHeight={targetHeight}
      onBoundsMeasured={onBoundsMeasured}
    />
  );
}
