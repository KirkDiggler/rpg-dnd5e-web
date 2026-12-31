import { editPresentation } from './regionPalette';
import type { RoomDraft } from './roomDraft';
import { carryUnknownKeys, objectShape } from './strictShape';

export interface FurnishingIntent {
  purposes: string[];
  styles: string[];
}
export function readIntent(value: unknown, path: string): FurnishingIntent {
  const input = objectShape(value, path);
  function ids(key: string): string[] {
    const list = input[key];
    if (
      !Array.isArray(list) ||
      list.length > 64 ||
      !list.every(
        (x) =>
          typeof x === 'string' &&
          x.trim() === x &&
          x.length > 0 &&
          x.length <= 80
      ) ||
      new Set(list).size !== list.length
    )
      throw Error(`${path}.${key}: expected distinct IDs.`);
    return [...list];
  }
  const intent = { purposes: ids('purposes'), styles: ids('styles') };
  carryUnknownKeys(input, ['purposes', 'styles'], intent);
  return intent;
}
export function setIntent(
  draft: RoomDraft,
  id: string,
  value: FurnishingIntent
) {
  const intent = readIntent(value, 'furnishingIntent');
  return editPresentation(draft, id, (entry) => {
    if (
      intent.purposes.length ||
      intent.styles.length ||
      Object.keys(intent).length > 2
    )
      entry.furnishingIntent = intent;
    else delete entry.furnishingIntent;
  });
}
