import { GENERATED_NPC_APPEARANCE_PROVIDER as pin } from '@/generated/npcAppearanceCatalog';
import { useEffect, useState } from 'react';
import { NPC_APPEARANCE_FAMILIES } from './npcAppearanceChoices';
import { npcAppearanceThumbnailKey } from './npcAppearanceThumbnailKey';

const root = '/models/synty/npcs/thumbnails/';
const empty = new Map<string, string>();
let request: Promise<ReadonlyMap<string, string>> | undefined;

// Only current, known full-body defaults. The private index supplies digests,
// never URLs, display names, document values or extra appearance identities.
export function preparedImages(data: unknown): ReadonlyMap<string, string> {
  if (
    !data ||
    typeof data !== 'object' ||
    !('schema' in data) ||
    data.schema !== 1 ||
    !('manifest' in data) ||
    data.manifest !== pin.manifestSha256 ||
    !('selection' in data) ||
    data.selection !== pin.selectionSha256 ||
    !('entries' in data) ||
    !data.entries ||
    typeof data.entries !== 'object'
  )
    return empty;
  const entries = data.entries as Record<string, unknown>;
  const images = new Map<string, string>();
  for (const { defaultLook: entry } of NPC_APPEARANCE_FAMILIES) {
    const row = entries[entry.assetRef];
    if (
      Array.isArray(row) &&
      row.length === 2 &&
      row[0] === entry.standingSha256 &&
      typeof row[1] === 'string' &&
      /^[a-f0-9]{64}$/.test(row[1])
    )
      images.set(npcAppearanceThumbnailKey(entry), `${root}${row[1]}.png`);
  }
  return images;
}

async function load() {
  try {
    const response = await fetch(`${root}index.json?pin=${pin.commit}`, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok ? preparedImages(await response.json()) : empty;
  } catch {
    return empty;
  }
}

export function usePreparedThumbnails(enabled: boolean) {
  const [images, setImages] = useState<ReadonlyMap<string, string>>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    // Share one attempt across pickers, but let the next open recover after
    // a transient failure. Never spin retries while this picker is open.
    request ??= load().then((result) => {
      if (!result.size) request = undefined;
      return result;
    });
    void request.then((result) => {
      if (active) setImages(result);
    });
    return () => {
      active = false;
    };
  }, [enabled]);
  return enabled ? images : empty;
}
