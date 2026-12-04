import { AssetThumbnailImage } from '../world-building/AssetThumbnailImage';
import { WORLD_BUILDING_CATALOG_BY_REF } from '../world-building/catalog';
import { staticWallFit } from '../world-building/wallSectionAssets';
import { wallSectionOptions } from '../world-building/wallSectionEditing';
import type { EncounterStudioSession } from './studioSession';
import { StudioWallAppearanceChoices } from './StudioWallAppearanceChoices';
import { StudioWallConstraints } from './StudioWallConstraints';

export type WallPieceGroup = 'Walls' | 'Windows & sections' | 'Doors';
export function StudioWallPieces({
  session,
  group,
  chooseGroup,
  section,
  chooseSection,
  exit,
}: {
  session: EncounterStudioSession;
  group: WallPieceGroup;
  chooseGroup(group: WallPieceGroup): void;
  section: string | null;
  chooseSection(ref: string): void;
  exit(): void;
}) {
  const wall = session.wallEditing;
  const door = session.doorEditing;
  const bodies = wall.options.filter((o) => {
    const e = WORLD_BUILDING_CATALOG_BY_REF.get(o.ref);
    return e && staticWallFit(e)?.kind === 'body';
  });
  const options = group === 'Doors' ? door.options : wallSectionOptions();
  return (
    <section aria-label="Wall pieces" className="es-wall-controls">
      <h3>Wall pieces</h3>
      <div className="es-buttons">
        {(['Walls', 'Windows & sections', 'Doors'] as const).map((g) => (
          <button
            type="button"
            key={g}
            aria-pressed={group === g}
            onClick={() => chooseGroup(g)}
          >
            {g}
          </button>
        ))}
        <button type="button" onClick={exit}>
          Exit Wall
        </button>
      </div>
      {group === 'Walls' ? (
        <section aria-label="New wall palette">
          <p>Drag on the floor to draw. Start the next wall at the corner.</p>
          <StudioWallConstraints editing={wall} />
          <label>
            <input
              type="checkbox"
              checked={wall.snapEnabled}
              onChange={(e) => wall.setSnap(e.target.checked)}
            />
            Snap to hex centres, corners and side midpoints
          </label>
          {bodies.length ? (
            <StudioWallAppearanceChoices
              options={bodies}
              assetRef={wall.assetRef}
              onChoose={wall.setAsset}
            />
          ) : (
            <p role="status">No eligible wall bodies.</p>
          )}
        </section>
      ) : (
        <>
          <p>
            {group === 'Doors'
              ? 'Choose a working door, then click its position on a wall.'
              : 'Choose a static section, then click its position on a wall.'}
          </p>
          <div className="es-wall-options">
            {options.map((o) => (
              <button
                type="button"
                key={o.ref}
                title={o.ref}
                aria-pressed={
                  (group === 'Doors' ? door.assetRef : section) === o.ref
                }
                onClick={() =>
                  group === 'Doors'
                    ? door.setAsset(o.ref)
                    : chooseSection(o.ref)
                }
              >
                <AssetThumbnailImage
                  label={o.label}
                  url={WORLD_BUILDING_CATALOG_BY_REF.get(o.ref)?.thumbnail}
                  fallbackClassName="es-wall-thumbnail-fallback"
                />
                <span>{o.label}</span>
              </button>
            ))}
          </div>
          {options.length === 0 && (
            <p role="status">No eligible {group.toLowerCase()}.</p>
          )}
        </>
      )}
    </section>
  );
}
