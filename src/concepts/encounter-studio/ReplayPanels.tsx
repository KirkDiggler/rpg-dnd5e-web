import { useId, useState, type ReactNode } from 'react';
import { StudioDialog } from './StudioDialog';

interface Panel {
  id: string;
  label: string;
  content: ReactNode | ((open: (id: string) => void) => ReactNode);
}

/** Panels arrive bound. Moving a view or its controls never opens a run,
 * selects a creature, seeks a beat, or needs to know how any of those work. */
export function ReplayPanels({
  panels,
  controls,
  subject,
}: {
  panels: readonly [Panel, ...Panel[]];
  controls: ReactNode;
  subject: string;
}) {
  const prefix = useId();
  const [selected, select] = useState(panels[0].id);
  const [expanded, expand] = useState(false);
  const active = panels.find((panel) => panel.id === selected) ?? panels[0];
  const tabs = (
    <div role="tablist" aria-label="Run panels" className="es-replay-tabs">
      {panels.map(({ id, label }, index) => (
        <button
          key={id}
          id={`${prefix}-${id}`}
          type="button"
          role="tab"
          aria-controls={`${prefix}-content`}
          aria-selected={id === active.id}
          tabIndex={id === active.id ? 0 : -1}
          onClick={() => select(id)}
          onKeyDown={(e) => {
            const next =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? panels.length - 1
                  : e.key === 'ArrowRight'
                    ? (index + 1) % panels.length
                    : e.key === 'ArrowLeft'
                      ? (index + panels.length - 1) % panels.length
                      : -1;
            if (next < 0) return;
            e.preventDefault();
            select(panels[next]!.id);
            const buttons =
              e.currentTarget.parentElement?.querySelectorAll('button');
            buttons?.[next]?.focus();
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
  const body = (
    <div
      key={active.id}
      id={`${prefix}-content`}
      role="tabpanel"
      aria-labelledby={`${prefix}-${active.id}`}
      tabIndex={0}
      className="es-replay-content"
    >
      {typeof active.content === 'function'
        ? active.content((id) => {
            select(id);
            document.getElementById(`${prefix}-${id}`)?.focus();
          })
        : active.content}
    </div>
  );
  return (
    <>
      <div className="es-replay-head">
        {!expanded && tabs}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.focus();
            expand(true);
          }}
        >
          Expand
        </button>
      </div>
      {expanded ? (
        <StudioDialog
          title={`${active.label} · ${subject}`}
          closeLabel="Restore"
          host={document.querySelector('.encounter-studio')}
          onClose={() => expand(false)}
          className="es-dialog-replay"
        >
          <div className="es-replay-head">{tabs}</div>
          {controls}
          {body}
        </StudioDialog>
      ) : (
        body
      )}
    </>
  );
}
