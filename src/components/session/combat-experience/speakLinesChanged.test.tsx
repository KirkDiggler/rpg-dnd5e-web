/**
 * The open lines say when they changed under you (rpg-project#989, #1370).
 *
 * A conversation panel is open on a creature. A fresh read gives its lines
 * other `revision`s, and the player did nothing at that panel: the panel says
 * SPEAK_MOVED_ON_MESSAGE, quietly. Nothing is blocked or closed; a click
 * still sends the fresh revision. After a verb THIS HOOK sent (here, her own
 * Speak) the notice stays away, including for the echo of that verb's acts on
 * the stream.
 *
 * HOW A RE-READ IS DRIVEN: the route revokes authority
 * (`latest.invalidateAuthority()`, the call `handleSessionActs` and the
 * route's walk-accepted callback both make) and the Harness's
 * `authorityFresh` goes false, then true with the fresh declarations. That is
 * the path a run of acts takes, minus the network. What this level cannot
 * reach: the stream's own delivery (`SessionEncounterView.handleSessionActs`);
 * a route-level test would be the follow-up.
 */
import { create } from '@bufbuild/protobuf';
import {
  ClockKind,
  DeclarationSchema,
  MemberKind,
  ParticipantSchema,
  SpeakOptionSchema,
  Standing,
  TargetCandidateSchema,
  TargetKind,
  Verb,
  type Declaration,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TargetSurface } from './TargetSurface';
import { SPEAK_MOVED_ON_MESSAGE, selectCombatExperience } from './selection';
import { useSessionCombatExperience } from './useSessionCombatExperience';

const hoisted = vi.hoisted(() => ({
  speakFn: vi.fn(),
  scheduleRefresh: vi.fn(),
}));

vi.mock('@/api/client', () => ({
  sessionClient: { speak: hoisted.speakFn },
}));

const bard = create(ParticipantSchema, {
  member: 'bard-1',
  name: 'Standre',
  kind: MemberKind.PLAYER,
  standing: Standing.UP,
});
const guard = create(ParticipantSchema, {
  member: 'guard-1',
  name: 'Guard',
  kind: MemberKind.MONSTER,
  standing: Standing.UP,
});
const cook = create(ParticipantSchema, {
  member: 'cook-3',
  name: 'Cook',
  kind: MemberKind.MONSTER,
  standing: Standing.UP,
});
const names = new Map([
  ['bard-1', 'Standre'],
  ['guard-1', 'Guard'],
  ['cook-3', 'Cook'],
]);

/** The guard's two lines and the cook's one, each at the given revision. */
function offer(guardA: bigint, guardB: bigint, cookRev = 1n): Declaration {
  const line = (
    who: string,
    optionId: string,
    text: string,
    revision: bigint
  ) =>
    create(SpeakOptionSchema, {
      target: { case: 'memberId', value: who },
      optionId,
      line: text,
      available: true,
      interactionId: 'gate-talk',
      revision,
    });
  return create(DeclarationSchema, {
    id: 'v2.speak.gate.1',
    verb: Verb.SPEAK,
    available: true,
    targetKind: TargetKind.MEMBER,
    candidates: [
      create(TargetCandidateSchema, { member: 'guard-1', available: true }),
      create(TargetCandidateSchema, { member: 'cook-3', available: true }),
    ],
    speakOptions: [
      line('guard-1', 'troupe', "We're the troupe.", guardA),
      line('guard-1', 'threat', 'Move, or be moved.', guardB),
      line('cook-3', 'gossip', 'Heard anything?', cookRev),
    ],
  });
}

let latest: ReturnType<typeof useSessionCombatExperience>;

function Harness({
  declarations,
  authorityFresh = true,
}: {
  declarations: readonly Declaration[];
  authorityFresh?: boolean;
}) {
  latest = useSessionCombatExperience({
    session: 'gate',
    member: 'bard-1',
    clock: ClockKind.WORLD,
    active: '',
    authorityFresh,
    memberNames: names,
    participants: [bard, guard, cook],
    declarations,
    invalidateAuthoritySnapshots: () => {},
    scheduleRefresh: hoisted.scheduleRefresh,
  });
  const state = latest.presentationState;
  return (
    <>
      <span data-testid="notice">{state.changedOptionNotice ?? 'none'}</span>
      <TargetSurface
        phase={latest.phase}
        selection={selectCombatExperience(declarations, state)}
        isViewerTurn={false}
        showTurnNotice={false}
        memberNames={names}
        location={{ name: 'The Castle', area: 'Gate' }}
        renderMap={() => <span />}
        onTargetClick={latest.onTargetClick}
        speakTarget={state.speakTarget}
        onChooseSpeakTarget={latest.onChooseSpeakTarget}
        onSpeakOption={latest.onSpeakOption}
        onCancelSelection={latest.onCancelSelection}
      />
    </>
  );
}

function lineButtons(): string[] {
  const list = screen.queryByRole('list', { name: /^Lines for/ });
  if (!list) return [];
  return Array.from(list.querySelectorAll('button')).map(
    (button) => button.textContent ?? ''
  );
}

/** Open the panel on `who` from `declaration`. */
async function open(declaration: Declaration, who: string): Promise<void> {
  act(() => latest.onSelectDeclaration(declaration));
  await act(async () => {
    latest.onTargetClick(who);
  });
}

/** A re-read the way a run of acts (or a walk) drives it. */
function reread(
  rerender: (ui: React.ReactElement) => void,
  declaration: Declaration
): void {
  act(() => latest.invalidateAuthority());
  rerender(<Harness declarations={[declaration]} authorityFresh={false} />);
  rerender(<Harness declarations={[declaration]} authorityFresh />);
}

const notice = (): string => screen.getByTestId('notice').textContent ?? '';

beforeEach(() => {
  hoisted.speakFn.mockReset();
  hoisted.speakFn.mockResolvedValue({});
  hoisted.scheduleRefresh.mockReset();
});

describe('the open lines changed under the player', () => {
  it('1: both lines at new revisions shows the notice, lists them, and sends the new revision', async () => {
    const first = offer(1n, 4n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');
    expect(notice()).toBe('none');

    reread(rerender, offer(2n, 5n));

    expect(notice()).toBe(SPEAK_MOVED_ON_MESSAGE);
    expect(lineButtons()).toEqual([
      "“We're the troupe.”",
      '“Move, or be moved.”',
    ]);
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /Move, or be moved/ })
      );
    });
    expect(hoisted.speakFn.mock.calls[0][0].revision).toBe(5n);
  });

  it('2: the same revisions show nothing', async () => {
    const first = offer(1n, 4n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');

    reread(rerender, offer(1n, 4n));

    expect(notice()).toBe('none');
    expect(lineButtons()).toHaveLength(2);
  });

  it('3: her own line shows nothing, and neither does the echo of its acts', async () => {
    const first = offer(1n, 4n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');

    // She says a line. Her panel closes at once. When the answer returns she
    // opens it again on the same guard (the Harness's authority still reads
    // fresh at this level), so the panel is OPEN when her own re-read lands.
    let finish: () => void = () => {};
    hoisted.speakFn.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      })
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /troupe/ }));
    });
    await act(async () => {
      finish();
    });
    await open(first, 'guard-1');
    expect(lineButtons()).toHaveLength(2);

    // The guard noted something about her: new revisions on her own read.
    const afterSpeak = offer(2n, 5n);
    reread(rerender, afterSpeak);
    expect(notice()).toBe('none');

    // The echo of her own acts on the stream: same revisions as that read.
    reread(rerender, offer(2n, 5n));
    expect(notice()).toBe('none');
  });

  it('3b: her own WALK that changed a line shows the notice (the route sends the walk, so this hook cannot tell it from a stream act; a creature that sees her differently because she walked is worth telling her)', async () => {
    const first = offer(1n, 4n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');

    // The route's walk-accepted callback: `invalidateAuthority()`, a re-read.
    reread(rerender, offer(1n, 6n));

    expect(notice()).toBe(SPEAK_MOVED_ON_MESSAGE);
  });

  it('4: one line of two changed shows the notice', async () => {
    const first = offer(1n, 4n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');

    reread(rerender, offer(1n, 5n));

    expect(notice()).toBe(SPEAK_MOVED_ON_MESSAGE);
  });

  it('5: another target’s lines changing shows nothing', async () => {
    const first = offer(1n, 4n, 1n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');

    reread(rerender, offer(1n, 4n, 9n));

    expect(notice()).toBe('none');
  });

  it('6: picking a line clears it like every notice', async () => {
    const first = offer(1n, 4n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');
    reread(rerender, offer(2n, 5n));
    expect(notice()).toBe(SPEAK_MOVED_ON_MESSAGE);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /troupe/ }));
    });

    expect(notice()).not.toBe(SPEAK_MOVED_ON_MESSAGE);
  });

  it('7: acts arriving under the open panel (authority revoked, then a fresh read) show it', async () => {
    const first = offer(1n, 4n);
    const { rerender } = render(<Harness declarations={[first]} />);
    await open(first, 'guard-1');

    act(() => latest.invalidateAuthority());
    rerender(<Harness declarations={[first]} authorityFresh={false} />);
    // While revoked the last-good lines stay on screen and nothing is said.
    expect(lineButtons()).toHaveLength(2);
    expect(notice()).toBe('none');
    rerender(<Harness declarations={[offer(3n, 4n)]} authorityFresh />);

    expect(notice()).toBe(SPEAK_MOVED_ON_MESSAGE);
  });
});
