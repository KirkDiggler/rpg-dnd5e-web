/**
 * WHERE A MACHINE'S BOXES AND ARROWS GO (rpg-project#995). Pure and
 * deterministic: the same machine always lays out the same way.
 *
 * ROWS. The top row is the starting state and every state that can get
 * back to it, nearest the start first, then in the engine's order. Every other
 * state — the ones a step leads away to and never back, the sinks among
 * them last — is the lower row, in the order the steps lead. So every
 * arrow joins two neighbouring rows or runs within one.
 *
 * ARROWS. A step between two boxes side by side in a row is a straight
 * arrow in the gap between them, labelled in the gap. Every other drawn
 * step runs in a channel, a band above, between or below the rows, on its
 * own lane: up or down from each state it leaves to the lane, along it, and
 * down or up into its target. A step several states share leaves them by
 * one dashed bracket on its lane, drawn once. A vertical stroke only ever
 * runs from a box into the channel beside its own row, so by construction
 * no stroke crosses a box. Within a channel no two arrows' verticals share
 * an x, so two arrows never read as one line, and a lane's words go where
 * no other arrow's stroke crosses them. `overlapsOf` checks boxes and words
 * against each other; `strokeFaultsOf` checks strokes: no two arrows'
 * strokes on one line over a shared stretch, and no arrow's words crossed
 * by another arrow's stroke.
 *
 * Text is measured by an estimate per character, not the browser: what
 * does not fit a box or a gap is cut with an ellipsis, and the full text is
 * kept for the mark's tooltip and the detail pane.
 */
import type { ReadBackStatement } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/authoring/v1alpha1/service_pb';
import {
  actValueOf,
  ALSO_WORDS,
  alsoOf,
  beatLabel,
  holdLabel,
  shortBeatLabel,
  stayLabel,
  stayParts,
  type MachineEdge,
  type MachineState,
  type MachineStep,
  type MachineView,
} from './machineView';
import type { MachineWords } from './machineWords';

export const STARTS_WORDS = 'starts here';
export const FINAL_WORDS = 'final';
export const NO_WAY_OUT_WORDS = 'no way out';

type PillKind = 'starts' | 'final' | 'no-way-out';

const MARGIN = 16;
const PAD = 12;
const TITLE_H = 26;
const LINE_H = 18;
/** How far a staying step's continued line sits in from its first. */
const INDENT = 12;
const BOX_MIN_W = 160;
const BOX_MAX_W = 300;
const GAP_MIN = 56;
const GAP_MAX = 220;
/** The studio's width for a drawing. A row its gaps' full labels would
 * push past it narrows those gaps back to their short labels (rpg-project#1012). */
const STUDIO_W = 1100;
const LANE_GAP = 34;
const CHANNEL_PAD = 12;
const CHANNEL_EMPTY = 20;
const LABEL_ABOVE = 5;
const CAPTION_BELOW = 14;
/** The least distance between two arrows' vertical strokes in a channel. */
const SEPARATION = 12;
/** Estimated advance per character: a little wide, so an estimate never
 * undercuts the text it measures. */
const CHAR = { line: 7, title: 8.8, pill: 6.4, caption: 6.4 } as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LaidText {
  /** What is drawn (cut to fit). */
  text: string;
  /** The whole text. */
  full: string;
  x: number;
  /** The baseline. */
  y: number;
  /** The estimated width of `text`. */
  w: number;
  anchor: 'start' | 'middle';
}

export interface LaidLine extends LaidText {
  muted: boolean;
  statement: ReadBackStatement;
}

export interface LaidBox {
  /** The mark's id: `state:<id>`. */
  id: string;
  state: MachineState;
  rect: Rect;
  row: number;
  title: LaidText;
  pills: (LaidText & { kind: PillKind; rect: Rect })[];
  lines: LaidLine[];
  /** Every statement the box stands for: the state's, its staying steps'
   * and its holds'. */
  statements: ReadBackStatement[];
  /** What its staying steps connect that the drawing does not know, raw:
   * in its hover text only. */
  also: string[];
}

export interface LaidPiece {
  /** The mark's id: `step:<edge id>@<row>`. */
  id: string;
  edge: MachineEdge;
  /** The states it leaves, in column order. */
  from: string[];
  to: string;
  steps: MachineStep[];
  /** The strokes without an arrowhead (lead-ins, the run along a lane). */
  strokes: string;
  /** The bracket a shared step leaves its states by, dashed. */
  bracket: string | null;
  /** The last stroke, into the target, with the arrowhead. */
  arrow: string;
  label: LaidText;
  /** Under a bracket: the states it leaves. */
  caption: LaidText | null;
  /** Every stroke above as an axis-aligned segment, for the checks. */
  segments: Segment[];
  /** What its steps connect that the drawing does not know, raw
   * (`role kind id`): in its hover text only, never drawn. */
  also: string[];
}

/** One straight stroke, horizontal or vertical. */
export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface MachineLayout {
  width: number;
  height: number;
  boxes: LaidBox[];
  pieces: LaidPiece[];
  /** What the machine remembers (encounter v0.228.0), drawn as a strip
   * above its states: the strip's word, then each flag and its starting
   * value. Empty when it declares no flag. */
  memory: LaidMemory[];
}

export interface LaidMemory extends LaidText {
  /** The flag's `routine.flag` statement; null for the strip's word. */
  statement: ReadBackStatement | null;
  /** The flag's name; null for the strip's word. */
  flag: string | null;
}

export const MEMORY_WORDS = 'Remembers';
const MEMORY_H = 24;

const estimate = (text: string, per: number): number =>
  Math.ceil(text.length * per);

/** `text` cut with an ellipsis to fit `room`. */
function fit(text: string, room: number, per: number): string {
  if (estimate(text, per) <= room) return text;
  const keep = Math.max(1, Math.floor(room / per) - 1);
  return `${text.slice(0, keep).trimEnd()}…`;
}

/** The two rows: the start and every state that gets back to it, then the
 * rest. */
function rowsOf(view: MachineView): [string[], string[]] {
  const ids = view.states.map((s) => s.id);
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  const back = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const step of view.steps)
    if (step.to !== null) {
      if (!out.get(step.from)!.includes(step.to))
        out.get(step.from)!.push(step.to);
      if (!back.get(step.to)!.includes(step.from))
        back.get(step.to)!.push(step.from);
    }
  const walk = (
    start: string,
    next: Map<string, string[]>
  ): Map<string, number> => {
    const seen = new Map([[start, 0]]);
    const queue = [start];
    while (queue.length) {
      const at = queue.shift()!;
      for (const to of next.get(at)!)
        if (!seen.has(to)) {
          seen.set(to, seen.get(at)! + 1);
          queue.push(to);
        }
    }
    return seen;
  };
  const reached = walk(view.initial, out);
  const returns = walk(view.initial, back);
  // By how many steps from the start, then in the engine's order.
  const top = [...reached.keys()]
    .filter((id) => returns.has(id))
    .sort(
      (a, b) =>
        reached.get(a)! - reached.get(b)! || ids.indexOf(a) - ids.indexOf(b)
    );
  const rest = ids.filter((id) => !top.includes(id));
  const rank = (id: string): [number, number, number] => [
    reached.get(id) ?? Number.MAX_SAFE_INTEGER,
    out.get(id)!.length === 0 ? 1 : 0,
    ids.indexOf(id),
  ];
  const before = (a: string, b: string): number => {
    const [x, y] = [rank(a), rank(b)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  };
  // In the order the steps lead (a topological order of the lower row);
  // a loop among them is broken at its first-ranked state.
  const lower: string[] = [];
  const left = new Set(rest);
  while (left.size) {
    const free = [...left].filter(
      (id) => !back.get(id)!.some((from) => left.has(from) && from !== id)
    );
    const pick = (free.length ? free : [...left]).sort(before)[0]!;
    lower.push(pick);
    left.delete(pick);
  }
  return [top, lower];
}

interface Attach {
  piece: number;
  other: number;
}

/** Lay out a machine, its labels in the engine's words when the studio
 * has them (`GetMachineWords`), else in its ids as before. */
export function layoutMachine(
  view: MachineView,
  words: MachineWords | null = null
): MachineLayout {
  const rows = rowsOf(view).filter((row) => row.length > 0);
  const rowOf = new Map<string, number>();
  const colOf = new Map<string, number>();
  rows.forEach((row, r) =>
    row.forEach((id, c) => {
      rowOf.set(id, r);
      colOf.set(id, c);
    })
  );
  const stateOf = new Map(view.states.map((s) => [s.id, s]));

  // THE BOXES' CONTENTS, AND THEIR WIDTHS. A box has two forms: each
  // staying step on one line, or, where a row would not fit the studio's
  // width (plain words are long, rpg-project#1015), each step's parts on
  // lines of their own, the lists it acts from indented under its label.
  interface DraftLine {
    text: string;
    full: string;
    indent: number;
    muted: boolean;
    statement: ReadBackStatement;
  }
  interface Form {
    lines: DraftLine[];
    w: number;
    h: number;
  }
  interface Draft {
    state: MachineState;
    title: string;
    pills: { text: string; kind: PillKind; w: number }[];
    whole: Form;
    split: Form;
    /** The form drawn. */
    form: 'whole' | 'split';
    lines: DraftLine[];
    w: number;
    h: number;
  }
  const drafts = new Map<string, Draft>();
  for (const state of view.states) {
    const pills = [
      ...(state.initial
        ? [{ text: STARTS_WORDS, kind: 'starts' as const }]
        : []),
      ...(state.final ? [{ text: FINAL_WORDS, kind: 'final' as const }] : []),
      ...(state.noWayOut
        ? [{ text: NO_WAY_OUT_WORDS, kind: 'no-way-out' as const }]
        : []),
    ].map((pill) => ({ ...pill, w: estimate(pill.text, CHAR.pill) + 14 }));
    const holds: DraftLine[] = state.holds.map((hold) => {
      const text = holdLabel(hold);
      return {
        text,
        full: text,
        indent: 0,
        muted: true,
        statement: hold.statement,
      };
    });
    // A state that names the list a game's ask is answered from says so
    // (rpg-toolkit#2827). Placeholder wording.
    const plays: DraftLine[] = state.playList
      ? [
          {
            text: `plays from \`${state.playList}\``,
            full: `plays from \`${state.playList}\``,
            indent: 0,
            muted: false,
            statement: state.statement,
          },
        ]
      : [];
    const titleW =
      estimate(state.id, CHAR.title) +
      pills.reduce((sum, pill) => sum + pill.w + 8, 0);
    const formOf = (lines: DraftLine[]): Form & { cut: boolean } => {
      const widest = Math.max(
        titleW,
        ...lines.map((line) => line.indent + estimate(line.text, CHAR.line))
      );
      return {
        lines,
        w: Math.min(BOX_MAX_W, Math.max(BOX_MIN_W, widest + 2 * PAD)),
        h: 2 * PAD + TITLE_H + lines.length * LINE_H,
        cut: widest + 2 * PAD > BOX_MAX_W,
      };
    };
    const whole = formOf([
      ...plays,
      ...holds,
      ...state.stays.map((step) => {
        const text = stayLabel(step, words);
        return {
          text,
          full: text,
          indent: 0,
          muted: false,
          statement: step.statement,
        };
      }),
    ]);
    const split = formOf([
      ...plays,
      ...holds,
      ...state.stays.flatMap((step) => {
        const full = stayLabel(step, words);
        return stayParts(step, words).map((text, i) => ({
          text,
          full,
          indent: i === 0 ? 0 : INDENT,
          muted: false,
          statement: step.statement,
        }));
      }),
    ]);
    // A step's line the widest box would cut goes onto lines of its own.
    const start = whole.cut && !split.cut ? split : whole;
    drafts.set(state.id, {
      state,
      title: state.id,
      pills,
      whole,
      split,
      form: start === split ? 'split' : 'whole',
      lines: start.lines,
      w: start.w,
      h: start.h,
    });
  }

  // THE PIECES: each edge, split by the row of the states it leaves.
  interface PieceDraft {
    id: string;
    edge: MachineEdge;
    from: string[];
    to: string;
    steps: MachineStep[];
    full: string;
    short: string;
    kind: 'adjacent' | 'channel';
    channel: number;
  }
  const pieces: PieceDraft[] = [];
  for (const edge of view.edges) {
    const byRow = new Map<number, string[]>();
    for (const from of edge.from) {
      const r = rowOf.get(from)!;
      byRow.set(r, [...(byRow.get(r) ?? []), from]);
    }
    for (const [r, froms] of [...byRow].sort((a, b) => a[0] - b[0])) {
      const from = froms.sort((a, b) => colOf.get(a)! - colOf.get(b)!);
      const targetRow = rowOf.get(edge.to)!;
      const full = beatLabel(edge, words);
      // A step's whole words wider than any gap can be take a lane, where
      // they have the drawing's width (rpg-project#1015).
      const adjacent =
        from.length === 1 &&
        targetRow === r &&
        Math.abs(colOf.get(from[0]!)! - colOf.get(edge.to)!) === 1 &&
        estimate(full, CHAR.line) + 16 <= GAP_MAX;
      const channel =
        targetRow !== r ? Math.max(r, targetRow) : r === 0 ? 0 : r + 1;
      pieces.push({
        id: `step:${edge.id}@${r}`,
        edge,
        from,
        to: edge.to,
        steps: edge.steps.filter((step) => from.includes(step.from)),
        full,
        short: shortBeatLabel(edge, words),
        kind: adjacent ? 'adjacent' : 'channel',
        channel,
      });
    }
  }

  // EACH ROW'S BOXES IN THE FORM THAT FITS: while a row with its gaps at
  // their narrowest would be wider than the studio, its widest box whose
  // steps can still go onto lines of their own does; then the arrow in its
  // widest gap takes a lane instead, where its words have the drawing's
  // width (rpg-project#1015).
  const shortGap = (a: string, b: string): number => {
    const between = pieces.filter(
      (p) =>
        p.kind === 'adjacent' &&
        ((p.from[0] === a && p.to === b) || (p.from[0] === b && p.to === a))
    );
    return Math.min(
      GAP_MAX,
      Math.max(
        GAP_MIN,
        ...between.map((p) => estimate(p.short, CHAR.line) + 16)
      )
    );
  };
  rows.forEach((row, r) => {
    const total = (): number =>
      2 * MARGIN +
      row.slice(1).reduce((sum, id, c) => sum + shortGap(row[c]!, id), 0) +
      row.reduce((sum, id) => sum + drafts.get(id)!.w, 0);
    while (total() > STUDIO_W) {
      const narrower = row
        .map((id) => drafts.get(id)!)
        .filter((d) => d.form === 'whole' && d.split.w < d.whole.w)
        .sort((a, b) => b.w - a.w)[0];
      if (narrower) {
        Object.assign(narrower, {
          form: 'split',
          lines: narrower.split.lines,
          w: narrower.split.w,
          h: narrower.split.h,
        });
        continue;
      }
      const widest = pieces
        .filter(
          (p) =>
            p.kind === 'adjacent' &&
            rowOf.get(p.to) === r &&
            estimate(p.short, CHAR.line) + 16 > GAP_MIN
        )
        .sort(
          (a, b) =>
            estimate(b.short, CHAR.line) - estimate(a.short, CHAR.line) ||
            pieces.indexOf(a) - pieces.indexOf(b)
        )[0];
      if (!widest) break;
      widest.kind = 'channel';
      widest.channel = r === 0 ? 0 : r + 1;
    }
  });
  const rowH = rows.map((row) =>
    Math.max(...row.map((id) => drafts.get(id)!.h))
  );

  // THE GAPS between side-by-side boxes, wide enough for their labels; a
  // pair holds as many straight arrows as its height spaces out, and the
  // rest take a lane.
  const pairKey = (a: string, b: string): string =>
    colOf.get(a)! < colOf.get(b)! ? `${a}|${b}` : `${b}|${a}`;
  const pairs = new Map<string, PieceDraft[]>();
  for (const piece of pieces) {
    if (piece.kind !== 'adjacent') continue;
    const key = pairKey(piece.from[0]!, piece.to);
    const list = pairs.get(key) ?? [];
    const r = rowOf.get(piece.to)!;
    if ((list.length + 2) * 22 > rowH[r]!) {
      piece.kind = 'channel';
      piece.channel = r === 0 ? 0 : r + 1;
      continue;
    }
    pairs.set(key, [...list, piece]);
  }
  // Forward (left to right) above backward.
  for (const list of pairs.values())
    list.sort(
      (a, b) =>
        Number(colOf.get(a.from[0]!)! > colOf.get(a.to)!) -
          Number(colOf.get(b.from[0]!)! > colOf.get(b.to)!) ||
        pieces.indexOf(a) - pieces.indexOf(b)
    );
  const gapOf = (
    left: string,
    right: string,
    words: 'full' | 'short'
  ): number => {
    const list = pairs.get(pairKey(left, right)) ?? [];
    const widest = Math.max(
      0,
      ...list.map((p) => estimate(p[words], CHAR.line) + 16)
    );
    return Math.min(GAP_MAX, Math.max(GAP_MIN, widest));
  };
  // A row's gaps: wide enough for their full labels, unless that pushes
  // the row past the studio's width; then the widest gaps fall back to
  // their short labels, one at a time, until it fits or none is left. The
  // full label stays the mark's tooltip and is in the detail pane.
  const gapsOf = (row: readonly string[]): number[] => {
    const gaps = row.slice(1).map((id, c) => gapOf(row[c]!, id, 'full'));
    const floors = row.slice(1).map((id, c) => gapOf(row[c]!, id, 'short'));
    const boxes = row.reduce((sum, id) => sum + drafts.get(id)!.w, 0);
    const total = (): number =>
      2 * MARGIN + boxes + gaps.reduce((sum, g) => sum + g, 0);
    while (total() > STUDIO_W) {
      let widest = -1;
      gaps.forEach((g, c) => {
        if (g > floors[c]! && (widest < 0 || g > gaps[widest]!)) widest = c;
      });
      if (widest < 0) break;
      gaps[widest] = floors[widest]!;
    }
    return gaps;
  };

  // THE CHANNELS: one above the top row, one between each pair of rows,
  // one below the last; a lane per channelled piece.
  const channels = rows.length + 1;
  const lanes: PieceDraft[][] = Array.from({ length: channels }, () => []);
  for (const piece of pieces) {
    if (piece.kind !== 'channel') continue;
    // A single row has two free sides. Put a returning arrow below it
    // instead of letting its verticals push the forward label off its line.
    if (
      rows.length === 1 &&
      piece.from.every((id) => colOf.get(id)! > colOf.get(piece.to)!)
    )
      piece.channel = 1;
    lanes[piece.channel]!.push(piece);
  }
  // Above the top row, the outermost lane's words are crossed by no other
  // arrow's stroke (every other one stops below it): the longest words go
  // there, so they are drawn whole (rpg-project#1015).
  lanes[0]!.sort(
    (a, b) =>
      estimate(b.full, CHAR.line) - estimate(a.full, CHAR.line) ||
      pieces.indexOf(a) - pieces.indexOf(b)
  );
  const channelH = lanes.map((list, c) =>
    list.length
      ? 2 * CHANNEL_PAD + list.length * LANE_GAP
      : c === 0 || c === channels - 1
        ? 0
        : CHANNEL_EMPTY
  );

  // PLACE THE BOXES.
  const rect = new Map<string, Rect>();
  // WHAT IT REMEMBERS: one strip above the states, wrapped at the studio's
  // width.
  const memory: LaidMemory[] = [];
  if (view.flags.length) {
    let mx = MARGIN;
    let my = MARGIN + 13;
    const put = (
      text: string,
      statement: ReadBackStatement | null,
      flag: string | null
    ): void => {
      const w = estimate(text, CHAR.line);
      if (mx > MARGIN && mx + w > STUDIO_W - MARGIN) {
        mx = MARGIN;
        my += LINE_H;
      }
      memory.push({
        text,
        full: text,
        x: mx,
        y: my,
        w,
        anchor: 'start',
        statement,
        flag,
      });
      mx += w + 16;
    };
    put(MEMORY_WORDS, null, null);
    for (const flag of view.flags)
      put(
        `${flag.name}: ${actValueOf(flag.is)?.text ?? ''}`.trim(),
        flag.statement,
        flag.name
      );
  }
  const memoryH = memory.length
    ? memory[memory.length - 1]!.y - MARGIN + MEMORY_H - 13
    : 0;
  let y = MARGIN + memoryH;
  const channelTop: number[] = [];
  let width = 0;
  rows.forEach((row, r) => {
    channelTop[r] = y;
    y += channelH[r]!;
    let x = MARGIN;
    const gaps = gapsOf(row);
    row.forEach((id, c) => {
      if (c > 0) x += gaps[c - 1]!;
      const w = drafts.get(id)!.w;
      rect.set(id, { x, y, w, h: rowH[r]! });
      x += w;
    });
    width = Math.max(width, x + MARGIN);
    y += rowH[r]!;
  });
  channelTop[rows.length] = y;
  y += channelH[rows.length]!;
  const height = y + MARGIN;
  const centre = (id: string): number => rect.get(id)!.x + rect.get(id)!.w / 2;

  // WHERE EACH PIECE MEETS EACH BOX: spread along the side, ordered by
  // where the other end is, so lead-ins cross as little as they can.
  const sideOf = (id: string, channel: number): 'top' | 'bottom' =>
    channel <= rowOf.get(id)! ? 'top' : 'bottom';
  const attaches = new Map<string, Attach[]>();
  const attach = (id: string, side: string, at: Attach): void => {
    const key = `${id}|${side}`;
    attaches.set(key, [...(attaches.get(key) ?? []), at]);
  };
  pieces.forEach((piece, index) => {
    if (piece.kind !== 'channel') return;
    const others = piece.from.map(centre);
    for (const from of piece.from)
      attach(from, sideOf(from, piece.channel), {
        piece: index,
        other: centre(piece.to),
      });
    attach(piece.to, sideOf(piece.to, piece.channel), {
      piece: index,
      other: others.reduce((a, b) => a + b, 0) / others.length,
    });
  });
  const attachX = new Map<string, number>();
  for (const [key, list] of attaches) {
    const id = key.slice(0, key.lastIndexOf('|'));
    const r = rect.get(id)!;
    const sorted = [...list].sort(
      (a, b) => a.other - b.other || a.piece - b.piece
    );
    sorted.forEach((at, i) =>
      attachX.set(
        `${key}|${at.piece}`,
        Math.round(
          r.x + PAD + ((r.w - 2 * PAD) * (i + 1)) / (sorted.length + 1)
        )
      )
    );
  }
  // EACH ARROW ITS OWN VERTICALS. Within one channel, no two arrows'
  // vertical strokes share an x (they would read as one line from one box
  // to another): a clash moves the later one along its box's side to the
  // nearest free x, in steps of SEPARATION.
  for (let c = 0; c < channels; c++) {
    const used: { x: number; piece: number }[] = [];
    const inChannel = [...attachX.keys()]
      .map((full) => {
        const parts = full.split('|');
        const piece = Number(parts.pop());
        const side = parts.pop()!;
        return { full, id: parts.join('|'), side, piece };
      })
      .filter(({ piece }) => pieces[piece]!.channel === c)
      .sort(
        (a, b) =>
          attachX.get(a.full)! - attachX.get(b.full)! || a.piece - b.piece
      );
    for (const at of inChannel) {
      const r = rect.get(at.id)!;
      const want = attachX.get(at.full)!;
      const free = (x: number): boolean =>
        used.every(
          (u) => u.piece === at.piece || Math.abs(u.x - x) >= SEPARATION
        );
      let x = want;
      for (let step = 1; !free(x) && step < 64; step++) {
        const offset = Math.ceil(step / 2) * SEPARATION * (step % 2 ? 1 : -1);
        const tryX = want + offset;
        if (tryX < r.x + PAD / 2 || tryX > r.x + r.w - PAD / 2) continue;
        x = tryX;
      }
      attachX.set(at.full, x);
      used.push({ x, piece: at.piece });
    }
  }
  const pointOf = (
    id: string,
    channel: number,
    piece: number
  ): { x: number; y: number } => {
    const side = sideOf(id, channel);
    const r = rect.get(id)!;
    return {
      x: attachX.get(`${id}|${side}|${piece}`)!,
      y: side === 'top' ? r.y : r.y + r.h,
    };
  };

  const label = (
    full: string,
    short: string,
    room: number,
    x: number,
    baseline: number,
    anchor: 'start' | 'middle'
  ): LaidText => {
    const chosen = estimate(full, CHAR.line) <= room ? full : short;
    const text = fit(chosen, room, CHAR.line);
    return { text, full, x, y: baseline, w: estimate(text, CHAR.line), anchor };
  };

  const laidPieces: LaidPiece[] = [];
  // Straight arrows in the gaps.
  for (const list of pairs.values())
    list.forEach((piece, i) => {
      const from = rect.get(piece.from[0]!)!;
      const to = rect.get(piece.to)!;
      const forward = from.x < to.x;
      const top = Math.max(from.y, to.y);
      const h = Math.min(from.h, to.h);
      const ly = Math.round(top + (h * (i + 1)) / (list.length + 1));
      const x1 = forward ? from.x + from.w : from.x;
      const x2 = forward ? to.x : to.x + to.w;
      const room = Math.abs(x2 - x1) - 12;
      laidPieces.push({
        id: piece.id,
        edge: piece.edge,
        from: piece.from,
        to: piece.to,
        steps: piece.steps,
        also: alsoOfSteps(piece.steps),
        strokes: '',
        bracket: null,
        arrow: `M ${x1} ${ly} H ${x2 + (forward ? -2 : 2)}`,
        segments: [{ x1, y1: ly, x2, y2: ly }],
        label: label(
          piece.full,
          piece.short,
          room,
          (x1 + x2) / 2,
          ly - LABEL_ABOVE,
          'middle'
        ),
        caption: null,
      });
    });
  // Lanes: the strokes first, every lane's, then the words.
  const placed: {
    laid: LaidPiece;
    lo: number;
    hi: number;
    endX: number;
    laneY: number;
    short: string;
  }[] = [];
  lanes.forEach((list, c) =>
    list.forEach((piece, lane) => {
      const index = pieces.indexOf(piece);
      const laneY = channelTop[c]! + CHANNEL_PAD + 18 + lane * LANE_GAP;
      const starts = piece.from.map((id) => pointOf(id, c, index));
      const end = pointOf(piece.to, c, index);
      const xs = starts.map((p) => p.x);
      const lo = Math.min(...xs);
      const hi = Math.max(...xs);
      const leads = starts.map((p) => `M ${p.x} ${p.y} V ${laneY}`);
      const runFrom = end.x < lo ? lo : end.x > hi ? hi : null;
      const run = runFrom === null ? '' : `M ${runFrom} ${laneY} H ${end.x}`;
      const into = end.y > laneY ? end.y - 2 : end.y + 2;
      const laid: LaidPiece = {
        id: piece.id,
        edge: piece.edge,
        from: piece.from,
        to: piece.to,
        steps: piece.steps,
        also: alsoOfSteps(piece.steps),
        strokes: [...leads, run].filter(Boolean).join(' '),
        bracket: piece.from.length > 1 ? `M ${lo} ${laneY} H ${hi}` : null,
        arrow: `M ${end.x} ${laneY} V ${into}`,
        segments: [
          ...starts.map((p) => ({ x1: p.x, y1: p.y, x2: p.x, y2: laneY })),
          ...(piece.from.length > 1
            ? [{ x1: lo, y1: laneY, x2: hi, y2: laneY }]
            : []),
          ...(runFrom === null
            ? []
            : [{ x1: runFrom, y1: laneY, x2: end.x, y2: laneY }]),
          { x1: end.x, y1: laneY, x2: end.x, y2: end.y },
        ],
        label: label(
          piece.full,
          piece.short,
          Math.max(width - 2 * MARGIN - 8, 0),
          0,
          laneY - LABEL_ABOVE,
          'start'
        ),
        caption:
          piece.from.length > 1
            ? (() => {
                const full = `from ${piece.from.join(', ')}`;
                return {
                  text: full,
                  full,
                  x: 0,
                  y: laneY + CAPTION_BELOW,
                  w: estimate(full, CHAR.caption),
                  anchor: 'start' as const,
                };
              })()
            : null,
      };
      laidPieces.push(laid);
      placed.push({ laid, lo, hi, endX: end.x, laneY, short: piece.short });
    })
  );
  // THE WORDS ON A LANE go where no other arrow's stroke crosses them: the
  // nearest clear place to where they want to be, along the whole lane;
  // with none, past the rightmost stroke, and the drawing widens.
  const clearOf = (own: LaidPiece, text: LaidText, size: number): boolean =>
    laidPieces.every(
      (other) =>
        other === own ||
        other.segments.every(
          (segment) => !crosses(segment, textRect(text, size))
        )
    );
  /** Whether the words find a clear place on the lane, without widening
   * the drawing; they are left there when they do. */
  const clearPlace = (
    own: LaidPiece,
    text: LaidText,
    size: number,
    want: number
  ): boolean => {
    const hi = Math.max(MARGIN, width - MARGIN - text.w);
    const at = (x: number): boolean => {
      text.x = x;
      return clearOf(own, text, size);
    };
    const start = Math.round(Math.min(Math.max(want, MARGIN), hi));
    for (let d = 0; d <= Math.max(start - MARGIN, hi - start); d += 2) {
      if (start + d <= hi && at(start + d)) return true;
      if (start - d >= MARGIN && at(start - d)) return true;
    }
    return false;
  };
  const settle = (
    own: LaidPiece,
    text: LaidText,
    size: number,
    want: number,
    short?: string
  ): void => {
    if (clearPlace(own, text, size, want)) return;
    const rightmost = (): number =>
      Math.max(
        ...laidPieces.flatMap((p) => p.segments.flatMap((sg) => [sg.x1, sg.x2]))
      );
    // The full words find no clear place on the lane: past the rightmost
    // stroke while the drawing stays within the studio's width, else the
    // short ones where they are clear, before the drawing widens for them
    // (rpg-project#1015: plain words are longer).
    if (
      short !== undefined &&
      Math.round(rightmost() + 6) + text.w + MARGIN <= STUDIO_W
    ) {
      text.x = Math.round(rightmost() + 6);
      width = Math.max(width, text.x + text.w + MARGIN);
      return;
    }
    if (short !== undefined && short !== text.text) {
      const [was, wasW] = [text.text, text.w];
      text.text = fit(short, Math.max(width - 2 * MARGIN - 8, 0), CHAR.line);
      text.w = estimate(text.text, CHAR.line);
      if (clearPlace(own, text, size, want)) return;
      [text.text, text.w] = [was, wasW];
    }
    const right = Math.max(
      ...laidPieces.flatMap((p) => p.segments.flatMap((sg) => [sg.x1, sg.x2]))
    );
    text.x = Math.round(right + 6);
    width = Math.max(width, text.x + text.w + MARGIN);
  };
  for (const { laid, lo, hi, endX, short } of placed) {
    const spanLo = Math.min(lo, endX);
    const spanHi = Math.max(hi, endX);
    // A long label may overhang its stroke. Prefer its centre over that
    // stroke too; settle only moves it when another stroke is in the way.
    const want = (spanLo + spanHi - laid.label.w) / 2;
    settle(laid, laid.label, 12, want, short);
    if (laid.caption) settle(laid, laid.caption, 11, lo + 4);
  }
  // In the order the engine says the steps.
  laidPieces.sort(
    (a, b) =>
      pieces.findIndex((p) => p.id === a.id) -
      pieces.findIndex((p) => p.id === b.id)
  );

  const boxes: LaidBox[] = rows.flatMap((row, r) =>
    row.map((id) => {
      const draft = drafts.get(id)!;
      const box = rect.get(id)!;
      const state = stateOf.get(id)!;
      let pillX = box.x + box.w - PAD;
      const pills = [...draft.pills].reverse().map((pill) => {
        pillX -= pill.w;
        const at = pillX;
        pillX -= 8;
        return {
          text: pill.text,
          full: pill.text,
          kind: pill.kind,
          x: at + pill.w / 2,
          y: box.y + PAD + 13,
          w: pill.w,
          anchor: 'middle' as const,
          rect: { x: at, y: box.y + PAD, w: pill.w, h: 18 },
        };
      });
      const titleRoom =
        box.w - 2 * PAD - draft.pills.reduce((s, p) => s + p.w + 8, 0);
      const titleText = fit(draft.title, titleRoom, CHAR.title);
      return {
        id: `state:${id}`,
        state,
        rect: box,
        row: r,
        title: {
          text: titleText,
          full: draft.title,
          x: box.x + PAD,
          y: box.y + PAD + 14,
          w: estimate(titleText, CHAR.title),
          anchor: 'start' as const,
        },
        pills: pills.reverse(),
        lines: draft.lines.map((line, i) => {
          const text = fit(line.text, box.w - 2 * PAD - line.indent, CHAR.line);
          return {
            text,
            full: line.full,
            x: box.x + PAD + line.indent,
            y: box.y + PAD + TITLE_H + 13 + i * LINE_H,
            w: estimate(text, CHAR.line),
            anchor: 'start' as const,
            muted: line.muted,
            statement: line.statement,
          };
        }),
        also: alsoOfSteps(state.stays),
        statements: [
          state.statement,
          ...state.holds.map((hold) => hold.statement),
          ...state.stays.map((step) => step.statement),
        ].filter((st, i, all) => all.indexOf(st) === i),
      };
    })
  );
  for (const m of memory) width = Math.max(width, m.x + m.w + MARGIN);
  return { width, height, boxes, pieces: laidPieces, memory };
}

/** A text's box, from its estimate. */
export function textRect(text: LaidText, size = 12): Rect {
  const left = text.anchor === 'middle' ? text.x - text.w / 2 : text.x;
  return { x: left, y: text.y - size + 1, w: text.w, h: size + 3 };
}

const meet = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Every pair that overlaps: box with box, and any arrow label or bracket
 * caption with a box or with another label or caption. Empty for a sound
 * layout. */
export function overlapsOf(layout: MachineLayout): [string, string][] {
  const out: [string, string][] = [];
  const boxes = layout.boxes.map((b) => ({ name: b.id, rect: b.rect }));
  const texts = layout.pieces.flatMap((p) => [
    { name: `${p.id} label`, rect: textRect(p.label) },
    ...(p.caption
      ? [{ name: `${p.id} caption`, rect: textRect(p.caption, 11) }]
      : []),
  ]);
  const inside = (r: Rect): boolean =>
    r.x >= 0 &&
    r.y >= 0 &&
    r.x + r.w <= layout.width &&
    r.y + r.h <= layout.height;
  texts.push(
    ...(layout.memory ?? []).map((m, i) => ({
      name: `memory ${i}`,
      rect: textRect(m),
    }))
  );
  for (const t of [...boxes, ...texts])
    if (!inside(t.rect)) out.push([t.name, 'the drawing']);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      if (meet(boxes[i]!.rect, boxes[j]!.rect))
        out.push([boxes[i]!.name, boxes[j]!.name]);
  for (let i = 0; i < texts.length; i++) {
    for (const box of boxes)
      if (meet(texts[i]!.rect, box.rect)) out.push([texts[i]!.name, box.name]);
    for (let j = i + 1; j < texts.length; j++)
      if (meet(texts[i]!.rect, texts[j]!.rect))
        out.push([texts[i]!.name, texts[j]!.name]);
  }
  return out;
}

/** Which mark stands for a statement: its box, or the piece of the arrow
 * it is a step of. */
export function markOfStatement(
  layout: MachineLayout
): Map<ReadBackStatement, string> {
  const out = new Map<ReadBackStatement, string>();
  for (const piece of layout.pieces)
    for (const step of piece.steps)
      if (!out.has(step.statement)) out.set(step.statement, piece.id);
  for (const box of layout.boxes)
    for (const statement of box.statements)
      if (!out.has(statement)) out.set(statement, box.id);
  return out;
}

/** The statements a mark stands for, in the engine's order. */
export function statementsOfMark(
  layout: MachineLayout,
  id: string
): ReadBackStatement[] {
  const box = layout.boxes.find((b) => b.id === id);
  if (box) return box.statements;
  return (
    layout.pieces.find((p) => p.id === id)?.steps.map((s) => s.statement) ?? []
  );
}

/** The mark's accessible name: its state and its marks, in ids. */
export function boxName(box: LaidBox): string {
  const marks = box.pills.map((pill) => pill.text);
  return `State ${box.state.id}${marks.length ? ` (${marks.join(', ')})` : ''}`;
}

/** Every unknown connection of some steps, each once, raw. */
export const alsoOfSteps = (steps: readonly MachineStep[]): string[] => [
  ...new Set(steps.flatMap((step) => alsoOf(step))),
];

/** The raw list a mark's hover and aria text ends with, or empty. */
export const alsoText = (also: readonly string[]): string =>
  also.length ? `${ALSO_WORDS} ${also.join(', ')}` : '';

export function pieceName(piece: LaidPiece): string {
  const from =
    piece.from.length > 1
      ? `${piece.from.slice(0, -1).join(', ')} or ${piece.from.at(-1)}`
      : piece.from[0];
  const also = alsoText(piece.also);
  return `Step from ${from} to ${piece.to}, ${piece.label.full}${also ? `; ${also}` : ''}`;
}

const span = (a: number, b: number): [number, number] =>
  a < b ? [a, b] : [b, a];

/** Whether two segments lie on one line and share a stretch of it. */
function collinearOverlap(a: Segment, b: Segment): boolean {
  const vertical = (s: Segment): boolean => s.x1 === s.x2;
  if (vertical(a) && vertical(b) && a.x1 === b.x1) {
    const [p, q] = span(a.y1, a.y2);
    const [r, t] = span(b.y1, b.y2);
    return Math.min(q, t) - Math.max(p, r) > 0;
  }
  if (!vertical(a) && !vertical(b) && a.y1 === b.y1) {
    const [p, q] = span(a.x1, a.x2);
    const [r, t] = span(b.x1, b.x2);
    return Math.min(q, t) - Math.max(p, r) > 0;
  }
  return false;
}

/** Whether a segment passes through a rectangle's inside. */
function crosses(segment: Segment, r: Rect): boolean {
  const [x1, x2] = span(segment.x1, segment.x2);
  const [y1, y2] = span(segment.y1, segment.y2);
  return (
    x1 < r.x + r.w &&
    r.x < x2 + (x1 === x2 ? 0.001 : 0) &&
    y1 < r.y + r.h &&
    r.y < y2 + (y1 === y2 ? 0.001 : 0)
  );
}

/** Every stroke fault: two strokes of different arrows on one line over a
 * shared stretch (they would read as one line), and an arrow's label or
 * bracket caption crossed by another arrow's stroke. Empty for a sound
 * layout. */
export function strokeFaultsOf(layout: MachineLayout): string[] {
  const out: string[] = [];
  const { pieces } = layout;
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 1; j < pieces.length; j++)
      for (const a of pieces[i]!.segments)
        for (const b of pieces[j]!.segments)
          if (collinearOverlap(a, b))
            out.push(
              `${pieces[i]!.id} and ${pieces[j]!.id} share a line at ${JSON.stringify(a)}`
            );
  for (const own of pieces) {
    const texts = [
      { name: 'label', rect: textRect(own.label) },
      ...(own.caption
        ? [{ name: 'caption', rect: textRect(own.caption, 11) }]
        : []),
    ];
    for (const other of pieces) {
      if (other === own) continue;
      for (const text of texts)
        for (const segment of other.segments)
          if (crosses(segment, text.rect))
            out.push(`${own.id} ${text.name} is crossed by ${other.id}`);
    }
  }
  return out;
}

/** Where a jump lands for a mark on the drawing (the studio's reveal
 * contract, rpg-project#983): the box or arrow itself. */
export const machineMarkKey = (routine: string, mark: string) => ({
  kind: 'machine-mark',
  id: `${routine}|${mark}`,
});

/** Where a jump lands for the marked sentences in the detail pane. */
export const machineMarkedKey = (routine: string) => ({
  kind: 'machine-marked',
  id: routine,
});
