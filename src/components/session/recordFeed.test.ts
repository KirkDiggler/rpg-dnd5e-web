import { create } from '@bufbuild/protobuf';
import { Code, ConnectError } from '@connectrpc/connect';
import {
  TableStepActSchema,
  TableStepKind,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import {
  RecordEventSchema,
  type RecordEvent,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/record_pb';
import {
  GetRecordResponseSchema,
  StreamRecordResponseSchema,
  type GetRecordResponse,
  type StreamRecordResponse,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/record_service_pb';
import { describe, expect, it, vi } from 'vitest';
import {
  startRecordFeed,
  toRecordRow,
  type RecordFeedSnapshot,
} from './recordFeed';

function beat(id: string, name = 'moved', act = 'move:01HF'): RecordEvent {
  return create(RecordEventSchema, {
    id,
    beat: name,
    act,
    at: 1n,
    fieldsJson: new TextEncoder().encode(JSON.stringify({ beat: name })),
  });
}
function eventMsg(id: string): StreamRecordResponse {
  return create(StreamRecordResponseSchema, {
    item: { case: 'event', value: beat(id) },
  });
}
function laggedMsg(lastId: string): StreamRecordResponse {
  return create(StreamRecordResponseSchema, {
    item: { case: 'lagged', value: { lastId } },
  });
}
function page(
  ids: string[],
  restarted = false,
  more = false
): GetRecordResponse {
  return create(GetRecordResponseSchema, {
    events: ids.map((id) => beat(id)),
    restarted,
    more,
  });
}

// A stream that yields msgs, then either ends, fails, or stays open until
// aborted.
function scripted(
  msgs: StreamRecordResponse[],
  end: 'end' | 'fail' | 'hold' = 'end'
) {
  return async function* (signal: AbortSignal) {
    for (const m of msgs) yield m;
    if (end === 'fail') throw new Error('connection dropped');
    if (end === 'hold') {
      await new Promise<void>((resolve) =>
        signal.addEventListener('abort', () => resolve())
      );
    }
  };
}

function harness(
  streams: ((signal: AbortSignal) => AsyncIterable<StreamRecordResponse>)[],
  get: (afterId: string) => Promise<GetRecordResponse> = async () => page([])
) {
  const streamCalls: string[] = [];
  const getCalls: string[] = [];
  let snapshot: RecordFeedSnapshot = { rows: [], notice: undefined };
  const snapshots: RecordFeedSnapshot[] = [];
  const feed = startRecordFeed({
    stream: (afterId, signal) => {
      streamCalls.push(afterId);
      const next = streams.shift() ?? scripted([], 'hold');
      return next(signal);
    },
    get: (afterId) => {
      getCalls.push(afterId);
      return get(afterId);
    },
    onChange: (s) => {
      snapshot = s;
      snapshots.push({ rows: [...s.rows], notice: s.notice });
    },
    retryDelayMs: () => 0,
  });
  return {
    feed,
    streamCalls,
    getCalls,
    ids: () => snapshot.rows.map((r) => r.id),
    notice: () => snapshot.notice,
    snapshots,
  };
}

describe("recordFeed, a table step's audience and typed step (rpg-project#1529)", () => {
  const typed = create(TableStepActSchema, {
    tableId: 'mess-hall-table',
    kind: TableStepKind.TURNED,
  });
  const tableBeat = (audience: string[], tableStep?: typeof typed) => {
    const record = beat('T1', 'table_step');
    record.audience = audience;
    record.tableStep = tableStep;
    return record;
  };

  it('a table step keeps who it was told to and its typed step', () => {
    const row = toRecordRow(tableBeat(['alice'], typed));
    expect(row.audience).toEqual(['alice']);
    expect(row.tableStep?.kind).toBe(TableStepKind.TURNED);
  });

  it('a record-only table step keeps its empty audience, and no typed step is made up', () => {
    const row = toRecordRow(tableBeat([]));
    expect(row.audience).toEqual([]);
    expect(row.tableStep).toBeUndefined();
  });

  it('another beat carries neither unless the server named an audience', () => {
    const plain = toRecordRow(beat('M1', 'moved'));
    expect(plain.audience).toBeUndefined();
    expect(plain.tableStep).toBeUndefined();
  });
});

describe('recordFeed', () => {
  it('reads exact raw JSON, never the approximate Struct projection', () => {
    const record = beat('A1', 'behavior_config');
    record.fieldsJson = new TextEncoder().encode(
      '{"value":9007199254740993,"zero":0,"flag":false,"label":""}'
    );
    record.fields = { value: 9007199254740992, zero: 99 };
    const row = toRecordRow(record);
    expect(row.fields).toEqual({
      value: 9007199254740993n,
      zero: 0,
      flag: false,
      label: '',
    });
    expect(row.fieldsUnavailable).toBeUndefined();
  });

  it.each([
    new Uint8Array(),
    new Uint8Array([255]),
    new TextEncoder().encode('{broken'),
    new TextEncoder().encode('null'),
    new TextEncoder().encode('[1,2]'),
  ])(
    'keeps unavailable raw payload explicit without Struct fallback: %s',
    (fieldsJson) => {
      const record = beat('A1');
      record.fieldsJson = fieldsJson;
      record.fields = { plausible: true };
      const row = toRecordRow(record);
      expect(row.id).toBe('A1');
      expect(row.fields).toBeUndefined();
      expect(row.fieldsUnavailable).toMatch(/payload/i);
    }
  );
  it('opens from the oldest retained beat', async () => {
    const h = harness([scripted([eventMsg('A1'), eventMsg('A2')], 'hold')]);
    await vi.waitFor(() => expect(h.ids()).toEqual(['A1', 'A2']));
    expect(h.streamCalls).toEqual(['']);
    h.feed.stop();
  });

  it('resumes after last id', async () => {
    const h = harness([
      scripted([eventMsg('A1'), eventMsg('A2')], 'fail'),
      // The reopened stream overlaps by one; the row is not rendered twice.
      scripted([eventMsg('A2'), eventMsg('A3')], 'hold'),
    ]);
    await vi.waitFor(() => expect(h.ids()).toEqual(['A1', 'A2', 'A3']));
    expect(h.streamCalls).toEqual(['', 'A2']);
    h.feed.stop();
  });

  it('lagged re-reads then reopens', async () => {
    // The first page is short and says `more`: a page's length is not the
    // end signal, `more` is.
    const pages: Record<string, GetRecordResponse> = {
      A1: page(['B0000', 'B0001', 'B0002'], false, true),
      B0002: page(['C1']),
    };
    const h = harness(
      [scripted([eventMsg('A1'), laggedMsg('A1')]), scripted([], 'hold')],
      async (after) => pages[after] ?? page([])
    );
    await vi.waitFor(() => expect(h.streamCalls).toHaveLength(2));
    expect(h.getCalls).toEqual(['A1', 'B0002']);
    expect(h.streamCalls).toEqual(['', 'C1']);
    const ids = h.ids();
    expect(ids[ids.length - 1]).toBe('C1');
    expect(ids).toEqual([...ids].sort());
    h.feed.stop();
  });

  it('restarted replaces the buffer and says so once', async () => {
    const h = harness(
      [scripted([eventMsg('A1'), laggedMsg('A1')]), scripted([], 'hold')],
      async () => page(['Z1', 'Z2'], true)
    );
    await vi.waitFor(() => expect(h.ids()).toEqual(['Z1', 'Z2']));
    expect(h.notice()).toBe('Older beats aged out of the record.');
    // Once: the buffer is emptied by exactly one restart, and the notice
    // appears at that one moment and is never re-announced.
    const cleared = h.snapshots.filter((s) => s.rows.length === 0);
    expect(cleared).toHaveLength(1);
    const firstNoticed = h.snapshots.findIndex((s) => s.notice !== undefined);
    expect(h.snapshots[firstNoticed]?.rows).toHaveLength(0);
    h.feed.stop();
  });

  it('a stream that opens restarted replaces the buffer', async () => {
    const restarted = create(StreamRecordResponseSchema, {
      item: { case: 'restarted', value: {} },
    });
    const h = harness([
      scripted([eventMsg('A1'), eventMsg('A2')], 'fail'),
      scripted([restarted, eventMsg('Z1'), eventMsg('Z2')], 'hold'),
    ]);
    await vi.waitFor(() => expect(h.ids()).toEqual(['Z1', 'Z2']));
    expect(h.streamCalls).toEqual(['', 'A2']);
    expect(h.notice()).toBe('Older beats aged out of the record.');
    h.feed.stop();
  });

  it('a server-side Canceled reconnects after the last id', async () => {
    // The reviewer's probe: only our own abort stops the feed.
    const canceled = async function* (): AsyncIterable<StreamRecordResponse> {
      yield eventMsg('A1');
      throw new ConnectError('stream reset by proxy', Code.Canceled);
    };
    const h = harness([() => canceled(), scripted([], 'hold')]);
    await vi.waitFor(() => expect(h.streamCalls).toEqual(['', 'A1']));
    h.feed.stop();
  });

  it('starts from a held notice', async () => {
    const notice = 'Older beats aged out of the record.';
    let last: RecordFeedSnapshot | undefined;
    const feed = startRecordFeed({
      stream: (_after, signal) => scripted([eventMsg('Z2')], 'hold')(signal),
      get: async () => page([]),
      onChange: (s) => {
        last = s;
      },
      retryDelayMs: () => 0,
      rows: [{ id: 'Z1', at: 1n, act: '', beat: 'moved', fields: undefined }],
      notice,
    });
    await vi.waitFor(() =>
      expect(last?.rows.map((r) => r.id)).toEqual(['Z1', 'Z2'])
    );
    expect(last?.notice).toBe(notice);
    feed.stop();
  });

  it('does not mutate an earlier published snapshot when a new record arrives', async () => {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const held: RecordFeedSnapshot[] = [];
    const feed = startRecordFeed({
      stream: (_after, signal) =>
        (async function* () {
          yield eventMsg('A1');
          await next;
          yield eventMsg('A2');
          await new Promise<void>((resolve) =>
            signal.addEventListener('abort', () => resolve(), { once: true })
          );
        })(),
      get: async () => page([]),
      onChange: (value) => held.push(value),
      retryDelayMs: () => 0,
    });
    await vi.waitFor(() => expect(held).toHaveLength(1));
    release();
    await vi.waitFor(() => expect(held).toHaveLength(2));
    expect(held[0].rows.map((row) => row.id)).toEqual(['A1']);
    expect(held[1].rows).not.toBe(held[0].rows);
    feed.stop();
  });

  it('keeps configuration and table symbols after their rows age out', async () => {
    const config = create(StreamRecordResponseSchema, {
      item: { case: 'event', value: beat('A0000', 'behavior_config') },
    });
    const table = create(StreamRecordResponseSchema, {
      item: { case: 'event', value: beat('A0001', 'table') },
    });
    const many = Array.from({ length: 520 }, (_, i) =>
      eventMsg(`B${String(i).padStart(4, '0')}`)
    );
    const h = harness([scripted([config, table, ...many], 'hold')]);
    await vi.waitFor(() => expect(h.ids()).toHaveLength(500));
    expect(h.feed.snapshot().symbols?.map((row) => row.id)).toEqual([
      'A0000',
      'A0001',
    ]);
    h.feed.stop();
    const held = h.feed.snapshot();
    const resumed = startRecordFeed({
      stream: (_after, signal) => scripted([eventMsg('C1')], 'hold')(signal),
      get: async () => page([]),
      rows: held.rows,
      symbols: held.symbols,
      related: held.related,
      onChange: () => {},
      retryDelayMs: () => 0,
    });
    await vi.waitFor(() => expect(resumed.lastId()).toBe('C1'));
    expect(resumed.snapshot().symbols?.map((row) => row.id)).toEqual([
      'A0000',
      'A0001',
    ]);
    resumed.stop();
    const other = harness([scripted([eventMsg('N1')], 'hold')]);
    await vi.waitFor(() => expect(other.ids()).toEqual(['N1']));
    expect(other.feed.snapshot().symbols).toEqual([]);
    other.feed.stop();
  });

  it('retains a referenced pick when its decision is still in the visible window', async () => {
    const pick = create(StreamRecordResponseSchema, {
      item: { case: 'event', value: beat('A0000', 'answered') },
    });
    const decision = beat('A0001', 'behavior_decision');
    decision.fieldsJson = new TextEncoder().encode(
      JSON.stringify({ beat: 'behavior_decision', pick_record: 'A0000' })
    );
    const messages = [
      pick,
      create(StreamRecordResponseSchema, {
        item: { case: 'event', value: decision },
      }),
      ...Array.from({ length: 499 }, (_, i) =>
        eventMsg(`B${String(i).padStart(4, '0')}`)
      ),
    ];
    const h = harness([scripted(messages, 'hold')]);
    await vi.waitFor(() => expect(h.ids()).toHaveLength(500));
    expect(h.ids()[0]).toBe('A0001');
    expect(h.feed.snapshot().related?.map((row) => row.id)).toEqual(['A0000']);
    h.feed.stop();
  });

  it('reports disabled diagnostic access without reconnecting forever', async () => {
    const refused = async function* (): AsyncIterable<StreamRecordResponse> {
      yield* [];
      throw new ConnectError(
        'diagnostic record access is disabled',
        Code.PermissionDenied
      );
    };
    const h = harness([() => refused()]);
    await vi.waitFor(() =>
      expect(h.notice()).toContain('diagnostic record access is disabled')
    );
    expect(h.streamCalls).toEqual(['']);
    h.feed.stop();
  });

  it('caps the rows it keeps', async () => {
    const many = Array.from({ length: 520 }, (_, i) =>
      eventMsg(`A${String(i).padStart(4, '0')}`)
    );
    const h = harness([scripted(many, 'hold')]);
    await vi.waitFor(() => expect(h.ids()).toHaveLength(500));
    expect(h.ids()[0]).toBe('A0020');
    h.feed.stop();
  });
});
