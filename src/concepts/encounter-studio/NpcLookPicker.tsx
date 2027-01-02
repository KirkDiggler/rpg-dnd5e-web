import {
  NpcAppearanceThumbnailProducer,
  npcAppearanceThumbnailKey,
} from '@/npc-appearances';
import {
  NPC_APPEARANCE_FAMILIES,
  npcAppearanceOptions,
} from '@/npc-appearances/npcAppearanceChoices';
import { usePreparedThumbnails } from '@/npc-appearances/preparedThumbnails';
import { useCallback, useState } from 'react';
import { AssetThumbnailImage } from '../world-building/AssetThumbnailImage';

type Thumbnail =
  | { status: 'ready'; image: string }
  | { status: 'error'; message: string };

// Presentation cache only. The document stores just the exact published ref.
const THUMBNAILS = new Map<string, Thumbnail>();
const defaults = NPC_APPEARANCE_FAMILIES.map((family) => family.defaultLook);

export function NpcLookPicker({
  label,
  value,
  onChange,
  placement = false,
  entries = defaults,
  exact = false,
  headLabel,
  variants,
}: {
  variants?: readonly (typeof defaults)[number][];
  headLabel?: (ref: string) => string;
  exact?: boolean;
  entries?: typeof defaults;
  placement?: boolean;
  label: string;
  value: string;
  onChange(ref: string): void;
}): React.JSX.Element {
  const [, setRevision] = useState(0);
  const { family, current } = npcAppearanceOptions(value);
  const selected = current?.look;
  // Only show exact published combinations. Each strip holds the other axis fixed.
  const looks = selected ? (variants ?? family?.looks ?? []) : [];
  const styles = looks.filter(
    (entry) => entry.look?.skinPalette === selected?.skinPalette
  );
  const skins = looks.filter((entry) => entry.look?.style === selected?.style);
  const groups = [
    {
      title: label,
      entries,
      checked: exact ? value : family?.ref,
      axis: 'family',
    },
    { title: 'Style', entries: styles, checked: value, axis: 'style' },
    {
      title: 'Skin palette',
      entries: skins,
      checked: value,
      axis: 'skinPalette',
    },
  ] as const;
  // A cast recipe names a family. Only a placement can hold a variant.
  const visible = groups.filter(({ axis, entries }) =>
    placement ? axis !== 'family' && entries.length > 1 : axis === 'family'
  );
  const queue = visible.flatMap(({ entries }) => entries);
  const head = !!headLabel;
  const prepared = usePreparedThumbnails(!placement && !head);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const preparedUrl = (key: string) =>
    failed.has(key) ? undefined : prepared?.get(key);
  const pending =
    prepared &&
    queue.find((entry) => {
      const key = npcAppearanceThumbnailKey(entry, head);
      return !preparedUrl(key) && !THUMBNAILS.has(key);
    });
  const settle = useCallback((key: string, thumbnail: Thumbnail): void => {
    THUMBNAILS.set(key, thumbnail);
    setRevision((current) => current + 1);
  }, []);
  return (
    <fieldset className="es-look-picker">
      <legend>{label}</legend>
      {visible.map(({ title, entries, checked, axis }) => {
        return (
          <div key={axis}>
            {axis !== 'family' && <strong>{title}</strong>}
            <div role="radiogroup" aria-label={title} className="es-look-grid">
              {axis === 'family' && value && !family && (
                <button type="button" role="radio" aria-checked disabled>
                  Unavailable: {value}
                </button>
              )}
              {entries.map((entry) => {
                const key = npcAppearanceThumbnailKey(entry, head);
                const url = preparedUrl(key);
                const thumbnail = THUMBNAILS.get(key);
                const name =
                  axis === 'family'
                    ? (headLabel?.(entry.assetRef) ?? entry.displayName)
                    : `${title} ${entry.look?.[axis]}`;
                const active = checked === entry.assetRef;
                return (
                  <button
                    key={entry.assetRef}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={name}
                    className="es-look-option"
                    onClick={() => {
                      if (!active) onChange(entry.assetRef);
                    }}
                  >
                    {url || thumbnail ? (
                      <AssetThumbnailImage
                        url={
                          url ??
                          (thumbnail?.status === 'ready'
                            ? thumbnail.image
                            : undefined)
                        }
                        onUnavailable={
                          url
                            ? () =>
                                setFailed((previous) =>
                                  new Set(previous).add(key)
                                )
                            : undefined
                        }
                        eager={active}
                        label={name}
                        fallbackClassName="es-look-thumbnail-fallback"
                      />
                    ) : (
                      <span
                        className="es-look-thumbnail-fallback"
                        role="img"
                        aria-label={`Preview loading for ${name}`}
                        data-thumbnail-state="loading"
                      >
                        Loading preview
                      </span>
                    )}
                    <span>{axis === 'family' ? name : entry.look?.[axis]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {pending && (
        <NpcAppearanceThumbnailProducer
          appearance={pending}
          head={head}
          onComplete={(key, image) => settle(key, { status: 'ready', image })}
          onError={(key, message) => settle(key, { status: 'error', message })}
          onRootError={(message) => {
            for (const entry of queue) {
              const key = npcAppearanceThumbnailKey(entry, head);
              if (!preparedUrl(key) && !THUMBNAILS.has(key))
                THUMBNAILS.set(key, { status: 'error', message });
            }
            setRevision((current) => current + 1);
          }}
        />
      )}
    </fieldset>
  );
}
