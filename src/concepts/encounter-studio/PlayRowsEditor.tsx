/**
 * THE ROWS OF A PLAY LIST (rpg-project#1458, ruling 20): the list a state
 * plays from (`play: <list>`), or the routine's `table`, holds rows that each
 * play a way, `{play: <way>, weight: N}`. They are edited here, never with the
 * combat row form, which does not know a way.
 *
 * A row is drawn as a way and a weight (with its share of the draw). Its
 * `when`, and any other key, is shown as written and kept byte for byte by
 * every edit; a row that plays no way is shown as written, kept, and may be
 * moved or removed. The engine judges: a way the game lacks, a non-play row
 * in a play list and a list that does not exist are its refusals, shown on the
 * row or list they name.
 */
import { useState } from 'react';
import { RowRefusalLines } from '../world-building/RowRefusalLines';
import { useRowRefusalsAt } from '../world-building/rowRefusals';
import type { GameWay } from './gameWays';
import {
  newPlayRow,
  playRowOf,
  playShareOf,
  withPlayRowWay,
  withPlayRowWeight,
} from './machineEdit';

const KNOWN_KEYS = new Set(['play', 'weight', 'when']);

/** A row's YAML-ish text, for what the form cannot draw. */
const asWritten = (value: unknown): string => JSON.stringify(value);

export function PlayRowsEditor({
  routine,
  listKey,
  rows,
  ways,
  rowSentences,
  onCommitRows,
}: {
  routine: string;
  listKey: string;
  rows: readonly unknown[];
  /** The ways the game has, with the engine's sentence for each. */
  ways: readonly GameWay[];
  /** The engine's sentence of each row of this list by index, when the
   * read-back is this document's. */
  rowSentences: ReadonlyMap<number, string>;
  /** Set the whole list. */
  onCommitRows(next: unknown[]): boolean;
}): React.JSX.Element {
  const [adding, setAdding] = useState(ways[0]?.way ?? '');
  const move = (index: number, by: number) => {
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(index + by, 0, row);
    onCommitRows(next);
  };
  const setRow = (index: number, row: unknown) =>
    onCommitRows(rows.map((r, i) => (i === index ? row : r)));
  const listAt = `behaviorDefinitions.${routine}.table.${listKey}`;
  const { refusals: listRefusals } = useRowRefusalsAt([listAt]);
  // The refusals of the list itself (not of one row, which show on the row).
  const own = listRefusals.filter(
    (r) => !/\[\d+\]/.test(r.path.slice(listAt.length))
  );
  const adder = adding !== '' ? adding : (ways[0]?.way ?? '');
  const sentenceOfWay = (way: string) =>
    ways.find((w) => w.way === way)?.sentence ?? null;
  return (
    <div className="es-play-rows" data-play-rows={listKey}>
      <RowRefusalLines refusals={own} />
      {rows.length === 0 && (
        <p className="es-help">No ways yet. Add one below.</p>
      )}
      <ol className="es-play-row-list" aria-label={`Ways of ${listKey}`}>
        {rows.map((raw, index) => (
          <PlayRow
            key={`${index}:${asWritten(raw)}`}
            routine={routine}
            listKey={listKey}
            index={index}
            raw={raw}
            rows={rows}
            ways={ways}
            sentence={rowSentences.get(index)}
            sentenceOfWay={sentenceOfWay}
            onSet={(row) => setRow(index, row)}
            onMove={(by) => move(index, by)}
            onRemove={() => onCommitRows(rows.filter((_, i) => i !== index))}
          />
        ))}
      </ol>
      <div className="es-play-add">
        {ways.length > 0 ? (
          <label>
            <span>Way</span>
            <select
              aria-label={`The way to add to ${listKey}`}
              value={adder}
              onChange={(e) => setAdding(e.target.value)}
            >
              {ways.map((w) => (
                <option key={w.way} value={w.way}>
                  {w.way}
                  {w.builtIn ? ' (built in)' : ''}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            <span>Way</span>
            <input
              aria-label={`The way to add to ${listKey}`}
              value={adding}
              onChange={(e) => setAdding(e.target.value)}
            />
          </label>
        )}
        {sentenceOfWay(adder) && (
          <span className="es-help" data-way-says="">
            {sentenceOfWay(adder)}
          </span>
        )}
        <button
          type="button"
          aria-label={`Add a way to ${listKey}`}
          disabled={adder.trim() === ''}
          onClick={() => onCommitRows([...rows, newPlayRow(adder.trim())])}
        >
          Add a way
        </button>
      </div>
    </div>
  );
}

function PlayRow({
  routine,
  listKey,
  index,
  raw,
  rows,
  ways,
  sentence,
  sentenceOfWay,
  onSet,
  onMove,
  onRemove,
}: {
  routine: string;
  listKey: string;
  index: number;
  raw: unknown;
  rows: readonly unknown[];
  ways: readonly GameWay[];
  sentence: string | undefined;
  sentenceOfWay(way: string): string | null;
  onSet(row: unknown): boolean;
  onMove(by: number): void;
  onRemove(): void;
}): React.JSX.Element {
  const { refusals, rowRef } = useRowRefusalsAt([
    `behaviorDefinitions.${routine}.table.${listKey}[${index}]`,
  ]);
  const row = playRowOf(raw);
  const share = playShareOf(rows, index);
  const name = `${listKey} row ${index + 1}`;
  const [weight, setWeight] = useState(
    row.weight === null ? '' : String(row.weight)
  );
  const commitWeight = () => {
    const text = weight.trim();
    if (text === '') {
      if (row.weight !== null) onSet(withPlayRowWeight(raw, null));
      return;
    }
    const n = Number(text);
    if (Number.isFinite(n) && n !== row.weight)
      onSet(withPlayRowWeight(raw, n));
  };
  const others =
    raw !== null && typeof raw === 'object' && !Array.isArray(raw)
      ? Object.keys(raw as object).filter((k) => !KNOWN_KEYS.has(k))
      : [];
  const wayChoices = ways.map((w) => w.way);
  if (row.way !== '' && !wayChoices.includes(row.way))
    wayChoices.unshift(row.way);
  return (
    <li
      ref={rowRef}
      className="es-play-row"
      data-play-row={index}
      data-drawable={row.drawable ? '' : undefined}
    >
      <div className="es-play-row-head">
        <span className="es-machine-step-name">Row {index + 1}</span>
        <button
          type="button"
          aria-label={`Move ${name} up`}
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label={`Move ${name} down`}
          disabled={index === rows.length - 1}
          onClick={() => onMove(1)}
        >
          ↓
        </button>
        <button
          type="button"
          className="wb-danger"
          aria-label={`Remove ${name}`}
          onClick={onRemove}
        >
          Remove
        </button>
      </div>
      {row.drawable ? (
        <>
          <label>
            <span>Plays the way</span>
            {ways.length > 0 ? (
              <select
                aria-label={`The way of ${name}`}
                value={row.way}
                onChange={(e) => onSet(withPlayRowWay(raw, e.target.value))}
              >
                {wayChoices.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            ) : (
              <input
                aria-label={`The way of ${name}`}
                defaultValue={row.way}
                onBlur={(e) =>
                  e.target.value.trim() !== '' &&
                  e.target.value.trim() !== row.way &&
                  onSet(withPlayRowWay(raw, e.target.value.trim()))
                }
              />
            )}
          </label>
          {sentenceOfWay(row.way) && (
            <p className="es-help" data-way-says="">
              {sentenceOfWay(row.way)}
            </p>
          )}
          <label>
            <span>Weight</span>
            <input
              type="number"
              min={1}
              aria-label={`Weight of ${name}`}
              value={weight}
              placeholder="1"
              onChange={(e) => setWeight(e.target.value)}
              onBlur={commitWeight}
              onKeyDown={(e) => e.key === 'Enter' && commitWeight()}
            />
          </label>
          {share && (
            <span className="es-help" data-share="">
              weight {share.mine} of {share.of}
              {share.allOpen ? '' : ' when every row is open'}
            </span>
          )}
          {row.when !== undefined && (
            <p className="es-help es-play-kept" data-play-when="">
              Only when, kept as written and not edited here:{' '}
              {sentence ?? <code>{asWritten(row.when)}</code>}
            </p>
          )}
          {others.length > 0 && (
            <p className="es-help es-play-kept" data-play-other="">
              Also kept as written: {others.join(', ')}.
            </p>
          )}
        </>
      ) : (
        <p className="es-help es-play-kept" data-play-undrawn="">
          Not a way, so the form does not draw it; kept as written:{' '}
          <code>{asWritten(raw)}</code>
          {sentence ? ` — ${sentence}` : ''}
        </p>
      )}
      <RowRefusalLines refusals={refusals} />
    </li>
  );
}
