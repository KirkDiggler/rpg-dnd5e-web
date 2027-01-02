import { GENERATED_NPC_APPEARANCE_PROVIDER as pin } from '@/generated/npcAppearanceCatalog';
import { NPC_APPEARANCE_FAMILIES } from '@/npc-appearances/npcAppearanceChoices';
import { preparedImages } from '@/npc-appearances/preparedThumbnails';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { NpcLookPicker } from './NpcLookPicker';
vi.mock('@/npc-appearances', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/npc-appearances')>()),
  NpcAppearanceThumbnailProducer: ({
    appearance,
  }: {
    appearance: { assetRef: string };
  }) => <span>Capture {appearance.assetRef}</span>,
}));
const entry = NPC_APPEARANCE_FAMILIES[0]!.defaultLook;
const props = {
  entries: [entry],
  label: 'Characters',
  value: entry.assetRef,
  onChange: vi.fn(),
};
afterEach(() => vi.unstubAllGlobals());
it('refuses stale pins, mismatched bodies and untrusted thumbnail paths', () => {
  const index = {
    schema: 1,
    manifest: pin.manifestSha256,
    selection: pin.selectionSha256,
    entries: { [entry.assetRef]: [entry.standingSha256, 'a'.repeat(64)] },
  };
  expect(preparedImages(index).size).toBe(1);
  for (const change of [
    { schema: 2 },
    { manifest: 'old' },
    { selection: 'old' },
    { entries: { [entry.assetRef]: ['other', 'a'.repeat(64)] } },
    { entries: { [entry.assetRef]: [entry.standingSha256, '../other'] } },
  ])
    expect(preparedImages({ ...index, ...change }).size).toBe(0);
});
it('retries a failed index on reopen, skips prepared model capture and recovers on image failure', async () => {
  const hash = 'a'.repeat(64);
  vi.stubGlobal(
    'fetch',
    vi
      .fn(async () =>
        Response.json({
          schema: 1,
          manifest: pin.manifestSha256,
          selection: pin.selectionSha256,
          entries: { [entry.assetRef]: [entry.standingSha256, hash] },
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
  );
  const first = render(<NpcLookPicker {...props} />);
  expect(await screen.findByText(`Capture ${entry.assetRef}`)).toBeTruthy();
  first.unmount();
  const { container, rerender } = render(<NpcLookPicker {...props} />);
  expect(screen.queryByText(/Capture /)).toBeNull();
  await waitFor(() =>
    expect(container.querySelector('img')?.getAttribute('src')).toBe(
      `/models/synty/npcs/thumbnails/${hash}.png`
    )
  );
  expect(screen.queryByText(/Capture /)).toBeNull();
  expect(container.querySelector('img')?.getAttribute('loading')).toBe('eager');
  rerender(<NpcLookPicker {...props} headLabel={() => 'Head'} />);
  expect(screen.getByText(/Capture /)).toBeTruthy();
  rerender(
    <NpcLookPicker
      {...props}
      entries={[{ ...entry, standingSha256: 'b'.repeat(64) }]}
    />
  );
  expect(screen.getByText(/Capture /)).toBeTruthy();
  rerender(<NpcLookPicker {...props} />);
  fireEvent.error(container.querySelector('img')!);
  expect(screen.getByText(`Capture ${entry.assetRef}`)).toBeTruthy();
});
