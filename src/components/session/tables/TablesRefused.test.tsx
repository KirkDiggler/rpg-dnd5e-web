import { create } from '@bufbuild/protobuf';
import { TableRefusedSchema } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/service_pb';
import { TableMoveSend } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/table_pb';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TablePanel } from './TablePanel';
import { TablesRefused } from './TablesRefused';
import {
  ANA,
  BETWEEN_HANDS,
  NAMES,
  offer,
  offers,
} from './tables.test-fixtures';

afterEach(cleanup);

const refused = (tableId: string, words: string) =>
  create(TableRefusedSchema, { tableId, words });

describe('a table the server could not read (rpg-project#1683)', () => {
  it('is listed beside a readable one with its words as given and no controls', () => {
    render(
      <>
        <TablePanel
          table={BETWEEN_HANDS}
          viewerMember={ANA}
          memberNames={NAMES}
          playing={null}
          busy={false}
          onMove={() => {}}
          answer={{
            offers: offers(offer(TableMoveSend.DEAL)),
            arrivedAt: 0,
            seq: 1,
          }}
        />
        <TablesRefused
          refused={[
            refused(
              'old-table',
              'This table was saved before the table changed.'
            ),
          ]}
        />
      </>
    );
    // Positive first: the readable table has its buttons.
    expect(screen.getByRole('button', { name: 'Deal' })).toBeTruthy();
    const row = screen.getByTestId('table-refused-old-table');
    expect(row.textContent).toContain('old-table');
    expect(row.textContent).toContain(
      'This table was saved before the table changed.'
    );
    expect(within(row).queryAllByRole('button')).toHaveLength(0);
  });

  it('two refused tables are two rows, in the order given; none draws nothing', () => {
    const view = render(
      <TablesRefused refused={[refused('b', 'why b'), refused('a', 'why a')]} />
    );
    expect(
      screen.getAllByTestId(/^table-refused-/).map((r) => r.textContent)
    ).toEqual(['b: why b', 'a: why a']);
    view.unmount();
    const none = render(<TablesRefused refused={[]} />);
    expect(none.container.innerHTML).toBe('');
  });
});
