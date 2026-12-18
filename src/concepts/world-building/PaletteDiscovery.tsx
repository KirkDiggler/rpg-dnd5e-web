import { copyMaterialOverrides } from '@/rendering/materialOverrides';
import type { WorldAtlasCatalog } from '@/rendering/worldMaterialTypes';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { WORLD_BUILDING_CATALOG_BY_REF } from './catalog';
import { readDiscoveryPick, workshopOrigin } from './discoveryBridge';
import type { PropLook } from './regionPalette';

export function PaletteDiscovery({
  name,
  references,
  atlas,
  add,
  close,
}: {
  name: string;
  references: PropLook[];
  atlas?: WorldAtlasCatalog;
  add: (look: PropLook) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState('Connecting to local discovery…');
  const [initial] = useState(references);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    if (ready) return;
    const timeout = setTimeout(
      () =>
        setStatus(
          'Discovery is offline. Close this window to use catalog search.'
        ),
      12000
    );
    return () => clearTimeout(timeout);
  }, [ready]);
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (
        event.origin !== workshopOrigin ||
        !frame.current ||
        event.source !== frame.current.contentWindow
      )
        return;
      if (event.data?.type === 'studio.ready.v1') {
        setReady(true);
        setStatus('Choose a finish to add to your palette.');
        frame.current.contentWindow?.postMessage(
          {
            type: 'studio.references.v1',
            looks: initial.map(({ ref, overrides }) => ({
              ref,
              overrides: copyMaterialOverrides(overrides),
            })),
          },
          workshopOrigin
        );
        return;
      }
      if (event.data?.type !== 'studio.pick.v1') return;
      const pick = readDiscoveryPick(event.data, atlas);
      if (!pick) {
        setStatus('That look is not available in this Studio catalog.');
        return;
      }
      add(pick);
      setStatus(
        `Selected ${WORLD_BUILDING_CATALOG_BY_REF.get(pick.ref)?.label} · ${pick.overrides[0]?.materialRef.split(':').pop() ?? 'Original'}`
      );
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [add, initial, atlas]);
  return createPortal(
    <dialog
      ref={dialog}
      className="rp-discovery"
      aria-label="Discover props"
      onCancel={close}
    >
      <header>
        <strong>Adding to {name}</strong>
        <span role="status">{status}</span>
        <button type="button" onClick={close}>
          Done
        </button>
      </header>
      <iframe
        ref={frame}
        title="Find matching finishes"
        src={`${workshopOrigin}/studio.html`}
      />
    </dialog>,
    document.body
  );
}
