import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PaletteDiscovery } from './PaletteDiscovery';
import { workshopOrigin } from './discoveryBridge';
import { readReview } from './indexReview';
import { originals, readLibrary } from './libraryCatalog';
import { lookKey } from './regionPalette';
import { createRoomDraft } from './roomDraft';
import { createEmptyScene } from './sceneState';
vi.mock('./LibraryPreview', () => ({ LibraryPreview: () => null }));
vi.mock('./discoveryBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./discoveryBridge')>()),
  workshopEnabled: true,
}));
const row = originals.find((r) => r.entry.source === 'generated')!;
const sha = row.entry.source === 'generated' ? row.entry.asset.glbSha256 : '';
const review = {
  pack: 'Example',
  revision: 42,
  sha,
  stamp: 'a'.repeat(64),
  patch: {},
  proposal: { quality: [], style: [], material: [] },
};
const record = { look: row.look, sha, option: 'Original', review };
const originalDialog = {
  showModal: HTMLDialogElement.prototype.showModal,
  close: HTMLDialogElement.prototype.close,
};
afterEach(() => {
  cleanup();
  Object.assign(HTMLDialogElement.prototype, originalDialog);
  vi.restoreAllMocks();
  vi.useRealTimers();
});
it('refuses review data from a different model and disables saves without valid evidence', () => {
  expect(readLibrary([record])[0].review?.revision).toBe(42);
  expect(
    readLibrary([{ ...record, review: { ...review, sha: 'different' } }])[0]
      .review
  ).toBeUndefined();
  for (const stamp of [undefined, 'short', 'x'.repeat(64)])
    expect(readReview({ ...review, stamp })?.revision).toBeUndefined();
});
it('saves the displayed revision and ignores forged replies from other sources and origins', async () => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  vi.useFakeTimers();
  const draft = createRoomDraft(createEmptyScene('scene'), 'site');
  const regions = draft.room.regions;
  render(
    <PaletteDiscovery
      open
      switchView={vi.fn()}
      close={vi.fn()}
      regions={regions}
      target={regions[0]}
      roomDraft={draft}
      changeIntent={vi.fn()}
      choose={vi.fn()}
      looks={[]}
      change={vi.fn()}
    />
  );
  const frame = (screen.getByTitle('Local discovery data') as HTMLIFrameElement)
    .contentWindow!;
  const post = vi.spyOn(frame, 'postMessage').mockImplementation(() => {});
  const receive = async (
    data: unknown,
    origin = workshopOrigin,
    source: Window = frame
  ) =>
    act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', { source, origin, data })
      );
    });
  await receive({ type: 'library.catalog', records: [record] });
  const click = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
  click('By pack');
  click('Example');
  click('Edit indexing');
  const vocabulary = {
    Quality: 'Makeshift Simple Fine Luxurious'.split(' '),
    Style:
      'Military Royal Rustic Scholarly Arcane Wild Industrial Religious'.split(
        ' '
      ),
    'Room suitability': ['Bedroom', 'Barracks', 'Library', 'Private office'],
    Material:
      'Wood Metal Stone Fabric Leather Glass Ceramic Paper Rope Plant Bone Food Wax Water'.split(
        ' '
      ),
    Condition: ['Unknown', 'Damaged', 'Worn', 'No damage spotted'],
  };
  for (const [name, values] of Object.entries(vocabulary)) {
    const buttons = within(screen.getByRole('group', { name }))
      .getAllByRole('button')
      .filter((b) => b.hasAttribute('aria-pressed'));
    expect(buttons.map((b) => b.textContent).sort()).toEqual(values.sort());
  }
  fireEvent.change(screen.getByLabelText(/Alternative names/), {
    target: { value: 'test alias' },
  });
  click('Save locally');
  expect(post).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'library.correct',
      key: lookKey(row.look),
      revision: 42,
      changes: { names: ['test alias'] },
    }),
    workshopOrigin
  );
  const saved = { type: 'library.saved', id: post.mock.calls[0][0].id };
  await receive(saved, 'https://example.org');
  await receive(saved, workshopOrigin, window);
  await receive({ ...saved, id: 'other' });
  expect(screen.queryByText('Saved locally')).toBeNull();
  await receive(saved);
  expect(screen.getByText('Saved locally')).toBeTruthy();
  click('For this region');
  const styles = within(
    screen.getByRole('region', { name: 'Region suggestions' })
  );
  for (const name of ['Industrial', 'Religious'])
    expect(styles.getByRole('button', { name })).toBeTruthy();
});
