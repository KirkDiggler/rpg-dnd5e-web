/**
 * A LINE SAID TO YOU OPENS YOUR LINES (rpg-project#989, slice 8g). Under the
 * new pieces a creature hails from its own machine and no `address` is sent:
 * the line itself, said to this member, is what opens the reply panel on the
 * speaker, once, outside a fight, when the player is idle and the speaker
 * offers at least one line at the fresh read.
 *
 * Driven the way hailFlow.test.tsx drives the hook: a run of acts goes to
 * `latest.acceptStreamActs`, then a fresh read is a rerender with a new
 * declarations array.
 */
import { create } from '@bufbuild/protobuf';
import {
  ClockKind,
  DeclarationSchema,
  MemberKind,
  ParticipantSchema,
  Slot,
  SpeakAddressSchema,
  SpeakOptionSchema,
  Standing,
  TargetCandidateSchema,
  TargetKind,
  Verb,
  type Declaration,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha1/types_pb';
import {
  ActSchema,
  Family,
  PartyKind,
  type Act,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TargetSurface } from './TargetSurface';
import { selectCombatExperience } from './selection';
import { useSessionCombatExperience } from './useSessionCombatExperience';

const hoisted = vi.hoisted(() => ({
  speakFn: vi.fn(),
  attackFn: vi.fn(),
}));

vi.mock('@/api/client', () => ({
  sessionClient: {
    speak: hoisted.speakFn,
    attack: hoisted.attackFn,
  },
}));

const visitor = create(ParticipantSchema, {
  member: 'visitor-1',
  name: 'Wren',
  kind: MemberKind.PLAYER,
  standing: Standing.UP,
});
const guard = create(ParticipantSchema, {
  member: 'gate-1',
  name: 'Gate guard',
  kind: MemberKind.MONSTER,
  standing: Standing.UP,
});

const names = new Map([
  ['visitor-1', 'Wren'],
  ['gate-1', 'Gate guard'],
  ['rat-1', 'Rat'],
]);

const TROUPE = "We're the troupe for the feast.";
const GUESTS = 'We are guests of the king.';

const line = (id: string, text: string) =>
  create(SpeakOptionSchema, {
    target: { case: 'memberId', value: 'gate-1' },
    optionId: id,
    line: text,
    available: true,
  });

/** The visitor's Speak row; `lines` are what the guard is offered. */
function speakRow(
  lines: readonly string[],
  { id = 'v2.speak.gate.1', addressed = false } = {}
): Declaration {
  return create(DeclarationSchema, {
    id,
    verb: Verb.SPEAK,
    slot: Slot.UNSPECIFIED,
    available: true,
    targetKind: TargetKind.MEMBER,
    candidates: [
      create(TargetCandidateSchema, { member: 'gate-1', available: true }),
    ],
    speakOptions: lines.map((text, index) => line(`line-${index}`, text)),
    address: addressed
      ? create(SpeakAddressSchema, {
          guardMemberId: 'gate-1',
          interactionId: 'front-gate',
        })
      : undefined,
  });
}

function attackRow(): Declaration {
  return create(DeclarationSchema, {
    id: 'v2.attack.1',
    verb: Verb.ATTACK,
    slot: Slot.ACTION,
    available: true,
    targetKind: TargetKind.MEMBER,
    candidates: [
      create(TargetCandidateSchema, { member: 'rat-1', available: true }),
    ],
  });
}

/** A speech act as the stream delivers it. */
function said({
  utterance = 'u1',
  speaker = 'gate-1',
  to = 'visitor-1',
  words = 'Halt. State your business at the,king’s gate.',
}: {
  utterance?: string;
  speaker?: string | null;
  to?: string | null;
  words?: string | null;
} = {}): Act {
  return create(ActSchema, {
    session: 'gate',
    id: `r-${utterance}`,
    act: `speak:${utterance}`,
    verb: 'speak',
    family: Family.ACT,
    body: {
      case: 'speech',
      value: {
        utterance,
        speaker:
          speaker === null
            ? undefined
            : { kind: PartyKind.MEMBER, id: speaker },
        spokenTo: to === null ? undefined : { kind: PartyKind.MEMBER, id: to },
        words: words === null ? undefined : words,
      },
    },
  });
}

let latest: ReturnType<typeof useSessionCombatExperience>;

function Harness({
  declarations,
  clock = ClockKind.WORLD,
  active = '',
}: {
  declarations: readonly Declaration[];
  clock?: ClockKind;
  active?: string;
}) {
  latest = useSessionCombatExperience({
    session: 'gate',
    member: 'visitor-1',
    clock,
    active,
    authorityFresh: true,
    memberNames: names,
    participants: [visitor, guard],
    declarations,
    invalidateAuthoritySnapshots: () => {},
    scheduleRefresh: () => {},
  });
  const state = latest.presentationState;
  return (
    <>
      <span data-testid="armed">{state.armedDeclarationId ?? 'none'}</span>
      <span data-testid="notice">{state.changedOptionNotice ?? 'none'}</span>
      <TargetSurface
        phase={latest.phase}
        selection={selectCombatExperience(declarations, state)}
        isViewerTurn={false}
        showTurnNotice={false}
        memberNames={names}
        location={{ name: 'The Castle', area: 'Front gate' }}
        renderMap={() => null}
        onTargetClick={latest.onTargetClick}
        speakTarget={state.speakTarget}
        onChooseSpeakTarget={latest.onChooseSpeakTarget}
        onSpeakOption={latest.onSpeakOption}
        onCancelSelection={latest.onCancelSelection}
      />
    </>
  );
}

const panelText = 'What do you say to Gate guard?';
const panelOpen = () => screen.queryByText(panelText) !== null;
const listed = (text: string) =>
  screen.queryByRole('button', { name: new RegExp(text.slice(0, 14)) }) !==
  null;

function hear(run: Act[], source: 'live' | 'catchup' = 'live'): void {
  act(() => latest.acceptStreamActs(run, { source }));
}

function pressEscape() {
  act(() => {
    fireEvent.keyDown(window, { key: 'Escape' });
  });
}

beforeEach(() => {
  hoisted.speakFn.mockReset();
  hoisted.speakFn.mockResolvedValue({});
  hoisted.attackFn.mockReset();
  hoisted.attackFn.mockResolvedValue({});
});

describe('a line said to you opens your lines', () => {
  it('1. opens on the speaker at the fresh read, with no click', () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said()]);
    expect(panelOpen()).toBe(false);

    rerender(<Harness declarations={[speakRow([TROUPE, GUESTS])]} />);

    expect(panelOpen()).toBe(true);
    expect(listed(TROUPE)).toBe(true);
    expect(listed(GUESTS)).toBe(true);
    expect(screen.getByTestId('armed').textContent).toBe('v2.speak.gate.1');
    expect(latest.hailFocus?.guard).toBe('gate-1');
    expect(screen.getByTestId('notice').textContent).toBe('none');
    expect(hoisted.speakFn).not.toHaveBeenCalled();
  });

  it('2. offers no line for him at the fresh read: nothing opens, now or later', () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said()]);

    rerender(
      <Harness declarations={[speakRow([], { id: 'v2.speak.gate.2' })]} />
    );
    expect(panelOpen()).toBe(false);

    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    rerender(<Harness declarations={[speakRow([TROUPE, GUESTS])]} />);
    expect(panelOpen()).toBe(false);
    expect(latest.hailFocus).toBeNull();
  });

  it('3. a line said to another member opens nothing', () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said({ to: 'someone-else' })]);

    rerender(<Harness declarations={[speakRow([TROUPE])]} />);

    expect(panelOpen()).toBe(false);
  });

  it('4. no addressee, no words, or her own line: nothing opens', () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said({ utterance: 'a', to: null })]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(false);

    hear([said({ utterance: 'b', words: null })]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(false);

    hear([said({ utterance: 'c', speaker: 'visitor-1' })]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(false);
  });

  it('5. never in a fight, and not when the world is the clock again', () => {
    const { rerender } = render(
      <Harness
        declarations={[speakRow([])]}
        clock={ClockKind.TURN}
        active="visitor-1"
      />
    );
    hear([said()]);

    rerender(
      <Harness
        declarations={[speakRow([TROUPE])]}
        clock={ClockKind.TURN}
        active="visitor-1"
      />
    );
    expect(panelOpen()).toBe(false);

    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(false);
  });

  it('6. waits for idle: an armed attack is not yanked, and it opens once she is idle', () => {
    const attack = attackRow();
    const { rerender } = render(
      <Harness declarations={[attack, speakRow([])]} />
    );
    act(() => latest.onSelectDeclaration(attack));
    expect(screen.getByTestId('armed').textContent).toBe('v2.attack.1');

    hear([said()]);
    rerender(<Harness declarations={[attack, speakRow([TROUPE])]} />);
    expect(screen.getByTestId('armed').textContent).toBe('v2.attack.1');
    expect(panelOpen()).toBe(false);

    // Putting the attack down is her own choice; the line still waits for
    // her, and the read that follows judges it.
    pressEscape();
    rerender(<Harness declarations={[attack, speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(true);
  });

  it('7. Escape closes it; the same line never reopens it; a new line does', () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said()]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(true);

    pressEscape();
    expect(panelOpen()).toBe(false);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    rerender(<Harness declarations={[speakRow([TROUPE, GUESTS])]} />);
    expect(panelOpen()).toBe(false);

    // The same line delivered again is still the same line.
    hear([said()]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(false);

    hear([said({ utterance: 'u2', words: 'Well? Speak up.' })]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(true);
  });

  it('8. a reply brings back what is left; with nothing left it stays closed', async () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said()]);
    rerender(<Harness declarations={[speakRow([TROUPE, GUESTS])]} />);
    expect(panelOpen()).toBe(true);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /We're the troupe/ }));
    });
    expect(hoisted.speakFn).toHaveBeenCalledTimes(1);
    expect(panelOpen()).toBe(false);

    hear([said({ utterance: 'u2', words: 'Not tonight.' })]);
    rerender(
      <Harness declarations={[speakRow([GUESTS], { id: 'v2.speak.gate.2' })]} />
    );
    expect(panelOpen()).toBe(true);
    expect(listed(GUESTS)).toBe(true);
    expect(listed(TROUPE)).toBe(false);

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: /guests of the king/ })
      );
    });
    expect(panelOpen()).toBe(false);
    hear([said({ utterance: 'u3', words: 'Pass.' })]);
    rerender(
      <Harness declarations={[speakRow([], { id: 'v2.speak.gate.3' })]} />
    );
    expect(panelOpen()).toBe(false);
  });

  it('9. closes quietly when he offers nothing more; a player who stepped back is left', () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said()]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(true);

    rerender(
      <Harness declarations={[speakRow([], { id: 'v2.speak.gate.2' })]} />
    );
    expect(panelOpen()).toBe(false);
    expect(screen.getByTestId('armed').textContent).toBe('none');
    expect(screen.getByTestId('notice').textContent).toBe('none');

    // Again, but she steps back to the target list first.
    hear([said({ utterance: 'u2', words: 'Again.' })]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    expect(panelOpen()).toBe(true);
    act(() => latest.onChooseSpeakTarget(null));
    expect(panelOpen()).toBe(false);
    const armedBefore = screen.getByTestId('armed').textContent;
    expect(armedBefore).not.toBe('none');
    rerender(<Harness declarations={[speakRow([])]} />);
    expect(screen.getByTestId('armed').textContent).toBe(armedBefore);
  });

  it('10. beside an address: one opening, one focus key; and no address does not close a line-opened panel', () => {
    const { rerender } = render(
      <Harness declarations={[speakRow([], { addressed: true })]} />
    );
    hear([said()]);
    rerender(
      <Harness declarations={[speakRow([TROUPE], { addressed: true })]} />
    );
    expect(panelOpen()).toBe(true);
    const key = latest.hailFocus?.key;
    rerender(
      <Harness declarations={[speakRow([TROUPE], { addressed: true })]} />
    );
    expect(latest.hailFocus?.key).toBe(key);
    expect(panelOpen()).toBe(true);

    // No address at all: a panel a line opened stays across reads that keep
    // offering his lines.
    rerender(<Harness declarations={[speakRow([])]} />);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    hear([said({ utterance: 'u2', words: 'Again.' })]);
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    const focus = latest.hailFocus?.key;
    rerender(<Harness declarations={[speakRow([TROUPE])]} />);
    rerender(<Harness declarations={[speakRow([TROUPE, GUESTS])]} />);
    expect(panelOpen()).toBe(true);
    expect(latest.hailFocus?.key).toBe(focus);
  });

  it('11. a catch-up page opens nothing', () => {
    const { rerender } = render(<Harness declarations={[speakRow([])]} />);
    hear([said()], 'catchup');

    rerender(<Harness declarations={[speakRow([TROUPE])]} />);

    expect(panelOpen()).toBe(false);
  });
});
