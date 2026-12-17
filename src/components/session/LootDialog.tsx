import type { GetLootResponse } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import { useState } from 'react';
import { Button } from '../ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/Dialog';
import { refusalMessage } from './refusal';

export type LootPreview =
  | { state: 'loading' }
  | { state: 'refused'; message: string }
  | { state: 'ready'; contents: GetLootResponse };

interface LootDialogProps {
  preview: LootPreview;
  pending: boolean;
  opener: HTMLElement | null;
  onClose: () => void;
  onLoot: (leave: string[]) => Promise<void>;
}

/** The viewer's private preview. Only unchecked, selectable item ids go back. */
export function LootDialog({
  preview,
  pending,
  opener,
  onClose,
  onLoot,
}: LootDialogProps) {
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [lootError, setLootError] = useState<string | null>(null);
  const contents = preview.state === 'ready' ? preview.contents : null;

  async function submit(): Promise<void> {
    if (!contents || pending) return;
    setLootError(null);
    const leave = contents.items
      .filter((item) => !item.owned && unticked.has(item.id))
      .map((item) => item.id);
    try {
      await onLoot(leave);
    } catch (error) {
      setLootError(refusalMessage(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (opener?.isConnected) {
            event.preventDefault();
            opener.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Loot</DialogTitle>
          <DialogDescription>Choose what to take.</DialogDescription>
        </DialogHeader>
        {preview.state === 'loading' && <p role="status">Looking for loot…</p>}
        {preview.state === 'refused' && <p role="alert">{preview.message}</p>}
        {contents &&
          (contents.items.length === 0 && contents.held.length === 0 ? (
            <p>There is nothing to carry.</p>
          ) : (
            <ul className="my-3 grid max-h-[50vh] gap-2 overflow-y-auto">
              {contents.items.map(({ id, name, count, owned }) => (
                <li key={`item:${id}`}>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!owned && !unticked.has(id)}
                      disabled={owned || pending}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setUnticked((current) => {
                          const next = new Set(current);
                          if (checked) next.delete(id);
                          else next.add(id);
                          return next;
                        });
                      }}
                    />
                    <span>
                      {name}
                      {count > 1 ? ` ×${count}` : ''}
                      {owned && ' — You already have one'}
                    </span>
                  </label>
                </li>
              ))}
              {contents.held.map(({ id, name }) => (
                <li key={`held:${id}`}>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked disabled />
                    <span>{name} — Comes with it</span>
                  </label>
                </li>
              ))}
            </ul>
          ))}
        {lootError !== null && <p role="alert">{lootError}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
          {contents && (
            <Button size="sm" disabled={pending} onClick={() => void submit()}>
              Loot
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
