/**
 * THE STUDIO OPENS WHAT THE ENGINE RUNS (rpg-project#1380). The converted
 * castle (rpg-project#1386) asks `noted` as a mapping — `{ topic, about:
 * anyone }`, `{ topic: standing, as: <x> }`. The studio opens it, writes it
 * back as read and carries every mapping through an edit elsewhere; it does
 * not judge what is inside (the engine does).
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { emitDungeon, parseDungeon } from '../../author/dungeonYaml';
import type { OptionShape } from '../world-building/answerTableShape';
import { validateOptionRequires } from '../world-building/answerTableShape';
import { RequiresFields } from '../world-building/LineWiringFields';
import {
  conversationLines,
  editCarrierLine,
  setConversationLines,
} from '../world-building/sharedLinesEdits';
import { exportDraftYaml, readDraftYaml } from './draftFile';
import castle from './fixtures/castle-without-interactions.v0.280.0.yaml?raw';

function read(text: string) {
  const result = readDraftYaml(text);
  if (!result.ok) throw new Error(result.refusal);
  return result;
}

type Parsed = Record<string, unknown>;
const parsed = (text: string): Parsed => parse(text) as Parsed;

/** The leaf-level differences of two parsed values, by path. */
function diff(a: unknown, b: unknown, path = ''): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (
    a !== null &&
    b !== null &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    Array.isArray(a) === Array.isArray(b)
  ) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].flatMap((k) =>
      diff(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
        `${path}.${k}`
      )
    );
  }
  return [path];
}

describe('the converted castle', () => {
  it('opens (catches: the refusal of a noted mapping)', () => {
    expect(readDraftYaml(castle).ok).toBe(true);
  });

  it('writes back as it was read (catches: a mapping dropped or reordered)', () => {
    const doc = read(castle);
    expect(exportDraftYaml(doc, doc.key)).toBe(castle);
  });

  it('an edit to the captain’s first line changes only that say (catches: a mapping rewritten by a neighbouring edit)', () => {
    const doc = read(castle);
    const options = doc.draft.room.monsterBindings!.captain!
      .options as unknown as OptionShape[];
    const first = options[0] as OptionShape;
    const edited = editCarrierLine(
      doc,
      { kind: 'creature', id: 'captain' },
      0,
      { ...first, say: 'Guests, are you? Name yourselves.' }
    );
    const after = exportDraftYaml(edited, doc.key);
    expect(diff(parsed(castle), parsed(after))).toHaveLength(1);
    expect(diff(parsed(castle), parsed(after))[0]).toMatch(/captain.*say$/);
    const requires = (
      parsed(after) as {
        room: {
          room: {
            monsterBindings: Record<
              string,
              { options: { requires: unknown[] }[] }
            >;
          };
        };
      }
    ).room.room.monsterBindings.captain!.options[0]!.requires;
    expect(requires[1]).toEqual({
      not: { noted: { topic: 'admitted', about: 'anyone' } },
    });
  });

  it('an edit through the conversation’s lines keeps the mapping (catches: setConversationLines dropping it)', () => {
    const doc = read(castle);
    const lines = conversationLines(doc, 'the-gate') as OptionShape[];
    const edited = setConversationLines(doc, 'the-gate', [
      { ...lines[0]!, say: 'We are the troupe, and late.' },
      ...lines.slice(1),
    ]);
    const after = exportDraftYaml(edited, doc.key);
    const changes = diff(parsed(castle), parsed(after));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatch(/the-gate\.lines\.0\.say$/);
    expect(after).toContain(
      '- not: { noted: { topic: admitted, about: anyone } }'
    );
  });
});

describe('a requirement whose noted is a mapping', () => {
  it('is carried with its keys in the order written (catches: a reorder)', () => {
    const kept = validateOptionRequires(
      { noted: { about: 'anyone', topic: 'admitted' } },
      'p'
    );
    expect(kept).toEqual({ noted: { about: 'anyone', topic: 'admitted' } });
    expect(Object.keys((kept as { noted: object }).noted)).toEqual([
      'about',
      'topic',
    ]);
  });

  it('is carried under not, and as the standing form', () => {
    expect(
      validateOptionRequires(
        { not: { noted: { topic: 'standing', as: 'arrested' } } },
        'p'
      )
    ).toEqual({ not: { noted: { topic: 'standing', as: 'arrested' } } });
  });

  it.each([
    ['empty text', ''],
    ['a number', 3],
    ['a list', []],
    ['null', null],
    ['true', true],
  ])('still refuses %s (catches: the mapping rule widened)', (_, value) => {
    expect(() => validateOptionRequires({ noted: value }, 'p')).toThrow(
      /noted: must name a topic/
    );
  });

  it('the line form shows it kept as written and commits nothing (catches: an edit control on a mapping)', () => {
    const onCommit = vi.fn();
    render(
      <RequiresFields
        owner="captain"
        line={1}
        requires={{ not: { noted: { topic: 'admitted', about: 'anyone' } } }}
        isProp={false}
        holdable={[]}
        onCommit={onCommit}
      />
    );
    expect(
      screen.getByText(/noted: \{"topic":"admitted","about":"anyone"\}/)
        .textContent
    ).toMatch(/kept as written/);
    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe('a placement’s own lines in the author builder’s writer', () => {
  it('write a noted mapping back as a mapping, keys in order (catches: the mapping written as text)', () => {
    const text = [
      'version: 2',
      'key: x',
      'name: x',
      'orientation: pointy',
      'void: opaque',
      'regions: []',
      'place:',
      '  - ref: "dnd5e:monsters:guard"',
      '    at: [0,0]',
      '    options:',
      '      - id: a',
      '        say: "Hello."',
      '        requires: { not: { noted: { topic: admitted, about: anyone } } }',
      '',
    ].join('\n');
    const out = emitDungeon(parseDungeon(text));
    expect(out).toContain(
      'requires: { not: { noted: { topic: admitted, about: anyone } } }'
    );
  });
});
