/** A placement's Add weapon and Remove weapon under Overrides
 * (rpg-project#721): each edit writes the placement's binding and keeps the
 * rest of its orders. */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { exportDraftYaml } from '../encounter-studio/draftFile';
import { decodeWorldBuilderV4Site } from './fixtures/worldBuilderV4Site';
import type { RoomMonsterBinding } from './roomDraft';
import { CreatureOrders } from './SitePolicies';

const fixture = decodeWorldBuilderV4Site();
const goblin = fixture.draft.room.monsterDeclarations.find(
  (monster) => monster.id === 'goblin-1'
)!;

function Harness({
  onBinding,
}: {
  onBinding(next: RoomMonsterBinding | undefined): void;
}) {
  const [binding, setBinding] = useState(
    fixture.draft.room.monsterBindings?.['goblin-1']
  );
  return (
    <CreatureOrders
      scope={{ factions: fixture.factions, dispositions: fixture.dispositions }}
      monster={goblin}
      room={fixture.draft.room}
      binding={binding}
      onOrdersChange={(next) => {
        setBinding(next);
        onBinding(next);
      }}
    />
  );
}

describe('placement weapon words (#1847)', () => {
  const bow = 'dnd5e:weapons:shortbow';
  const sword = 'dnd5e:weapons:scimitar';
  const spear = 'dnd5e:weapons:spear';

  it('writes the edited placement Weapons lists to YAML and drops emptied keys', () => {
    const seen: (RoomMonsterBinding | undefined)[] = [];
    render(<Harness onBinding={(next) => seen.push(next)} />);
    const write = () => {
      const binding = seen.at(-1);
      const monsterBindings = { ...fixture.draft.room.monsterBindings };
      if (binding) monsterBindings['goblin-1'] = binding;
      else delete monsterBindings['goblin-1'];
      return parse(
        exportDraftYaml(
          {
            scope: fixture,
            draft: {
              ...fixture.draft,
              room: { ...fixture.draft.room, monsterBindings },
            },
          },
          'placement-weapons'
        )
      ).room.room.monsterBindings['goblin-1'];
    };
    const weapons = within(screen.getByTestId('creature-weapons'));
    fireEvent.change(weapons.getByLabelText('New weapon reference'), {
      target: { value: spear },
    });
    fireEvent.click(weapons.getByRole('button', { name: 'Add weapon' }));
    fireEvent.click(
      weapons.getByRole('button', { name: `Move ${spear} earlier` })
    );
    expect(write()).toMatchObject({ weapons: [sword, spear, bow] });
    for (const [heading, label, ref, action] of [
      [
        /^Add weapon, in order/,
        'New added weapon reference',
        spear,
        'Add weapon',
      ],
      [
        /^Remove weapon, in order/,
        'New removed weapon reference',
        sword,
        'Remove weapon',
      ],
    ] as const) {
      const list = within(screen.getByRole('group', { name: heading }));
      fireEvent.change(list.getByLabelText(label), { target: { value: ref } });
      fireEvent.click(list.getByRole('button', { name: action }));
    }
    expect(write()).toMatchObject({
      addWeapons: [spear],
      removeWeapons: [sword],
    });
    for (const ref of [sword, spear, bow])
      fireEvent.click(weapons.getByRole('button', { name: `Remove ${ref}` }));
    fireEvent.click(
      screen.getByRole('button', { name: `Remove added weapon ${spear}` })
    );
    fireEvent.click(
      screen.getByRole('button', { name: `Remove removed weapon ${sword}` })
    );
    for (const key of ['weapons', 'addWeapons', 'removeWeapons'])
      expect(write()).not.toHaveProperty(key);
  });

  it('summarizes placement weapons in author words rather than raw keys', () => {
    const binding = {
      faction: 'goblins',
      weapons: [sword],
      addWeapons: [bow],
      removeWeapons: [spear],
    };
    render(
      <CreatureOrders
        scope={fixture}
        monster={goblin}
        room={fixture.draft.room}
        binding={binding}
      />
    );
    expect(screen.getByText(`Weapons: ${sword}`)).toBeTruthy();
    expect(screen.getByText(`Weapons to add: ${bow}`)).toBeTruthy();
    expect(screen.getByText(`Weapons to remove: ${spear}`)).toBeTruthy();
  });
});

describe('CreatureOrders — Add weapon and Remove weapon', () => {
  it('writes the placement binding in order, keeps its other orders, and moves', () => {
    const seen: (RoomMonsterBinding | undefined)[] = [];
    render(<Harness onBinding={(next) => seen.push(next)} />);
    const original = fixture.draft.room.monsterBindings?.['goblin-1'];
    const drop = screen.getByTestId('weapon-refs-removeWeapons');
    for (const ref of ['dnd5e:weapons:scimitar', 'dnd5e:weapons:shortbow']) {
      fireEvent.change(
        within(drop).getByLabelText('New removed weapon reference'),
        { target: { value: ref } }
      );
      fireEvent.click(
        within(drop).getByRole('button', { name: 'Remove weapon' })
      );
    }
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Move removed weapon dnd5e:weapons:shortbow earlier',
      })
    );
    const last = seen[seen.length - 1];
    expect(last?.removeWeapons).toEqual([
      'dnd5e:weapons:shortbow',
      'dnd5e:weapons:scimitar',
    ]);
    expect(last?.faction).toBe(original?.faction);
    expect(last?.options).toEqual(original?.options);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Remove removed weapon dnd5e:weapons:shortbow',
      })
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Remove removed weapon dnd5e:weapons:scimitar',
      })
    );
    expect(seen[seen.length - 1]).toEqual(original);
  });
});
