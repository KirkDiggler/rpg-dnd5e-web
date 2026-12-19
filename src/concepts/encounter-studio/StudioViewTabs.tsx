import type { EncounterStudioView } from './studioSession';

/** The library sits over either map; it is never a third viewport mode. */
export function StudioViewTabs({
  active,
  switchView,
  openLibrary,
  hidden,
}: {
  active: EncounterStudioView | 'library';
  switchView: (view: EncounterStudioView) => void;
  openLibrary?: () => void;
  hidden?: boolean;
}) {
  return (
    <nav className="es-buttons" aria-label="Studio view" hidden={hidden}>
      <button
        type="button"
        aria-pressed={active === 'layout'}
        onClick={() => switchView('layout')}
      >
        Layout
      </button>
      <button
        type="button"
        aria-pressed={active === '3d'}
        onClick={() => switchView('3d')}
      >
        3D
      </button>
      {(openLibrary || active === 'library') && (
        <button
          type="button"
          aria-pressed={active === 'library'}
          onClick={openLibrary}
        >
          Asset Library
        </button>
      )}
    </nav>
  );
}
