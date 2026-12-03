import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EquipmentPopover } from './EquipmentPopover';
import type { EquippedMap, ItemLike, SlotDefLike } from './equipmentTypes';

const SLOTS: SlotDefLike[] = [
  { key: 'main_hand', displayLabel: 'Main hand', accepts: ['weapon'] },
];
const ITEMS: ItemLike[] = [
  {
    ref: { module: 'dnd5e', type: 'item', id: 'longsword' },
    name: 'Longsword',
    statLine: '1d8 slashing',
    iconKey: '',
    kind: 'weapon',
    equipmentType: 'weapon',
    slotKeys: ['main_hand'],
    quantity: 1,
  },
];
const EQUIPPED: EquippedMap = {
  main_hand: { module: 'dnd5e', type: 'item', id: 'longsword' },
};

describe('EquipmentPopover', () => {
  it('renders nothing when closed', () => {
    render(
      <EquipmentPopover
        open={false}
        characterName="Sir Aldric"
        classLabel="Fighter"
        slots={SLOTS}
        equipped={EQUIPPED}
        items={ITEMS}
        armorClass={{ total: 18, note: '16 chain mail + 2 shield' }}
        mainHandDamage="1d8 slashing"
        onIntent={vi.fn()}
      />
    );
    expect(screen.queryByTestId('equipment-popover')).toBeNull();
  });

  it('renders the character name, class, AC total+note, and damage when open', () => {
    render(
      <EquipmentPopover
        open
        characterName="Sir Aldric"
        classLabel="Fighter"
        slots={SLOTS}
        equipped={EQUIPPED}
        items={ITEMS}
        armorClass={{ total: 18, note: '16 chain mail + 2 shield' }}
        mainHandDamage="1d8 slashing"
        onIntent={vi.fn()}
      />
    );
    const text = screen.getByTestId('equipment-popover').textContent ?? '';
    expect(text).toContain('Sir Aldric');
    expect(text).toContain('Fighter');
    expect(text).toContain('18');
    expect(text).toContain('16 chain mail + 2 shield');
    expect(text).toContain('1d8 slashing');
  });

  it('renders the slots and inventory sub-panels', () => {
    render(
      <EquipmentPopover
        open
        characterName="Sir Aldric"
        classLabel="Fighter"
        slots={SLOTS}
        equipped={EQUIPPED}
        items={ITEMS}
        armorClass={{ total: 18, note: '16 chain mail + 2 shield' }}
        mainHandDamage="1d8 slashing"
        onIntent={vi.fn()}
      />
    );
    expect(screen.getByTestId('equipment-slots')).toBeTruthy();
    expect(screen.getByTestId('inventory-light')).toBeTruthy();
  });

  it('degrades gracefully when armorClass is undefined (e.g. non-encounter response gap)', () => {
    render(
      <EquipmentPopover
        open
        characterName="Sir Aldric"
        classLabel={undefined}
        slots={SLOTS}
        equipped={EQUIPPED}
        items={ITEMS}
        armorClass={undefined}
        mainHandDamage=""
        onIntent={vi.fn()}
      />
    );
    expect(screen.getByTestId('equipment-popover').textContent ?? '').toContain(
      'Sir Aldric'
    );
  });

  it('shows the wallet balance alongside AC and damage when provided', () => {
    render(
      <EquipmentPopover
        open
        characterName="Sir Aldric"
        classLabel="Fighter"
        slots={SLOTS}
        equipped={EQUIPPED}
        items={ITEMS}
        armorClass={{ total: 18, note: '16 chain mail + 2 shield' }}
        mainHandDamage="1d8 slashing"
        onIntent={vi.fn()}
        walletCopper={235}
      />
    );
    const text = screen.getByTestId('equipment-popover').textContent ?? '';
    expect(text).toContain('2 gp 3 sp 5 cp');
  });

  it('renders no wallet text when walletCopper is omitted', () => {
    render(
      <EquipmentPopover
        open
        characterName="Sir Aldric"
        classLabel="Fighter"
        slots={SLOTS}
        equipped={EQUIPPED}
        items={ITEMS}
        armorClass={{ total: 18, note: '16 chain mail + 2 shield' }}
        mainHandDamage="1d8 slashing"
        onIntent={vi.fn()}
      />
    );
    const text = screen.getByTestId('equipment-popover').textContent ?? '';
    expect(text).not.toContain('gp');
    expect(text).not.toContain('cp');
  });

  describe('the Holding section (rpg-project#1512)', () => {
    const open = (held?: readonly string[]) =>
      render(
        <EquipmentPopover
          open
          characterName="Sir Aldric"
          classLabel="Fighter"
          slots={SLOTS}
          equipped={EQUIPPED}
          items={ITEMS}
          armorClass={undefined}
          mainHandDamage=""
          onIntent={vi.fn()}
          held={held}
        />
      );

    it('in a run with nothing held it shows "Holding", "Nothing held." and why a key is not above', () => {
      open([]);
      const section = screen.getByTestId('held-things');
      expect(within(section).getByText('Holding')).toBeTruthy();
      expect(within(section).getByText('Nothing held.')).toBeTruthy();
      expect(
        within(section).getByText(
          'Held things stay in this run. Things you take are in your inventory.'
        )
      ).toBeTruthy();
    });

    it('two things held are two lines, named as words, in the order they came to be held', () => {
      open(['purse', 'brass-key']);
      const lines = within(screen.getByTestId('held-things'))
        .getAllByRole('listitem')
        .map((li) => li.textContent);
      expect(lines).toEqual(['purse', 'brass key']);
      expect(screen.queryByText('Nothing held.')).toBeNull();
    });

    it('outside a run (no held list) the panel has no Holding section, beside the Carried section it does show', () => {
      open(undefined);
      expect(screen.getByTestId('inventory-light')).toBeTruthy();
      expect(screen.queryByTestId('held-things')).toBeNull();
      expect(screen.queryByText('Holding')).toBeNull();
    });
  });
});
