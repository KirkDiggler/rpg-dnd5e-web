/**
 * HeldThings (rpg-project#1448, slice rpg-project#1512) — the plain list of
 * what the character is HOLDING in this run, on the Equipment panel.
 *
 * A held thing lives in the encounter and ends with the run, so it is not in
 * the inventory above it; the short line says so. The list is the viewer's
 * holdings fold (`viewerHoldings.ts`), the same one the Leave button reads,
 * never a second. The fold carries prop ids only and the page has no label
 * for a thing that left the floor, so each is named as the Hold button
 * names it without a ref: its id read as words. In the order they came to
 * be held. This screen is to be redone: a list, not a design.
 */
import { authoredWords } from '../../session/holdingBeat';

export function HeldThings({ held }: { held: readonly string[] }) {
  return (
    <div
      className="equip-inventory equip-inventory-owned hud-skin"
      data-testid="held-things"
    >
      <div className="equip-inventory-header">Holding</div>
      <div className="equip-stats-note">
        Held things stay in this run. Things you take are in your inventory.
      </div>
      {held.length === 0 ? (
        <div className="equip-inventory-empty">Nothing held.</div>
      ) : (
        <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
          {held.map((id) => (
            <li key={id}>{authoredWords(id)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
