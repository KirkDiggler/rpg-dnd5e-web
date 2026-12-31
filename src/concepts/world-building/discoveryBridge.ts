import { copyMaterialOverrides } from '@/rendering/materialOverrides';
import type { WorldAtlasCatalog } from '@/rendering/worldMaterialTypes';
import { canPlaceLook, type PropLook } from './regionPalette';

// Local trial only. Production and bench never contact the private workshop.
export function discoveryOrigin(mode: string, port?: string) {
  if (
    mode === 'development' &&
    port &&
    /^[1-9]\d{3,4}$/.test(port) &&
    Number(port) >= 1024 &&
    Number(port) <= 65535
  )
    return `http://127.0.0.1:${port}`;
  return 'http://127.0.0.1:3214';
}
export const workshopOrigin = discoveryOrigin(
  import.meta.env.MODE,
  import.meta.env.VITE_STUDIO_DISCOVERY_PORT
);
export function allowWorkshop(mode: string, url: URL, configured: boolean) {
  return (
    mode === 'development' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    (configured || url.searchParams.get('discovery') === '1')
  );
}
export const workshopEnabled =
  typeof window !== 'undefined' &&
  allowWorkshop(
    import.meta.env.MODE,
    new URL(window.location.href),
    import.meta.env.VITE_STUDIO_DISCOVERY === '1'
  );
export function readDiscoveryPick(
  data: unknown,
  atlas?: WorldAtlasCatalog
): PropLook | null {
  if (
    !data ||
    typeof data !== 'object' ||
    !('type' in data) ||
    data.type !== 'studio.pick.v1' ||
    !('look' in data)
  )
    return null;
  const raw = data.look;
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('ref' in raw) ||
    typeof raw.ref !== 'string' ||
    !('overrides' in raw)
  )
    return null;
  try {
    const pick = {
      ref: raw.ref,
      overrides: copyMaterialOverrides(raw.overrides),
    };
    return canPlaceLook(pick, atlas) ? pick : null;
  } catch {
    return null;
  }
}
export function discoveryThumbnail(look: PropLook) {
  const [material] = look.overrides;
  if (
    !workshopEnabled ||
    !material ||
    !look.overrides.every((o) => o.materialRef === material.materialRef)
  )
    return undefined;
  return `${workshopOrigin}/studio-previews/${encodeURIComponent(look.ref)}/${encodeURIComponent(material.materialRef)}.png`;
}
