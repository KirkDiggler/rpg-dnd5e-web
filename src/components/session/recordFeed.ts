/**
 * recordFeed — the debug panel's copy of the session record (rpg-project#628,
 * event-stream R8, R14, R15, R28).
 *
 * The record stream is not per recipient and has no counting ids: the id is
 * an ordering key (R27), so this feed never infers a missed beat from the
 * numbers. Loss is the transport's to report (R28): a stream that ends with
 * `lagged` is caught up with GetRecord pages after the last id held, while
 * the server says `more`, then reopened
 * from the newest id. A dropped connection reopens after the last id held.
 * A read or a stream that says `restarted` (the id aged out of retention)
 * replaces the buffer and says so.
 *
 * Pure of React so the reconnect rules are tested without a component.
 */
import { Code, ConnectError } from '@connectrpc/connect';
import type { TableStepAct } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/act_pb';
import type { RecordEvent } from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/record_pb';
import type {
  GetRecordResponse,
  StreamRecordResponse,
} from '@kirkdiggler/rpg-api-protos/gen/ts/dnd5e/api/session/v1alpha2/record_service_pb';
import {
  appendRecordRows,
  bufferRecordRows,
  RECORD_MAX_ROWS,
} from './recordBuffer';
import { isRecordObject, parseRecordJSON } from './recordCapture';
export { RECORD_MAX_ROWS } from './recordBuffer';

/** GetRecord page size while catching up after a lag. */
export const RECORD_PAGE_LIMIT = 200;

export const RECORD_AGED_OUT_NOTICE = 'Older beats aged out of the record.';

/** One record beat as the panel shows it. */
export interface RecordRow {
  readonly id: string;
  readonly at: bigint;
  readonly act: string;
  readonly beat: string;
  readonly fields: Readonly<Record<string, unknown>> | undefined;
  /** Missing/malformed raw evidence is explicit; Struct is never a fallback. */
  readonly fieldsUnavailable?: string;
  /**
   * Who the entry was told to, as encounter member ids (the author's record,
   * read in development only). Absent when the source carries none (a file
   * saved before the audience was kept, or a record read from an older
   * server); an empty list is the record only, told to no one.
   */
  readonly audience?: readonly string[];
  /** The typed table step of a `table_step` beat: the table as that entry's
   * audience saw it. Absent on every other beat, and on a row from a file or
   * a server that predates it. */
  readonly tableStep?: TableStepAct;
}

export interface RecordFeedSnapshot {
  readonly rows: readonly RecordRow[];
  readonly notice: string | undefined;
  /** Configuration records have a run lifetime, not the visible row limit. */
  readonly symbols?: readonly RecordRow[];
  /** Available dependencies of visible diagnostic records, not a second log. */
  readonly related?: readonly RecordRow[];
}

export interface RecordFeedDeps {
  stream: (
    afterId: string,
    signal: AbortSignal
  ) => AsyncIterable<StreamRecordResponse>;
  get: (afterId: string, signal: AbortSignal) => Promise<GetRecordResponse>;
  onChange: (snapshot: RecordFeedSnapshot) => void;
  /** Delay before reconnect attempt n (0-based). */
  retryDelayMs: (attempt: number) => number;
  /** Where to resume from; "" is the oldest retained beat. */
  afterId?: string;
  rows?: readonly RecordRow[];
  symbols?: readonly RecordRow[];
  related?: readonly RecordRow[];
  /** The notice those rows carried, so a restart's hole stays visible. */
  notice?: string;
  /** The most rows held, newest last. The game's trace panel keeps
   * RECORD_MAX_ROWS (the default); the studio's watch keeps the whole run
   * (Infinity, rpg-project#1013). */
  limit?: number;
}

export interface RecordFeed {
  stop: () => void;
  lastId: () => string;
  snapshot: () => RecordFeedSnapshot;
}

/**
 * What the server said of who an entry was told to and its typed table step.
 * An audience is kept on a table step (an empty one is "the record only") and
 * wherever it names someone; the typed step only when the server sent one.
 * Nothing is made up for a server that sent neither.
 */
function audienceOf(
  event: RecordEvent
): Pick<RecordRow, 'audience' | 'tableStep'> {
  const out: { audience?: readonly string[]; tableStep?: TableStepAct } = {};
  if (event.beat === 'table_step' || event.audience.length > 0) {
    out.audience = [...event.audience];
  }
  if (event.tableStep) out.tableStep = event.tableStep;
  return out;
}

export function toRecordRow(event: RecordEvent): RecordRow {
  const identity = {
    id: event.id,
    at: event.at,
    act: event.act,
    beat: event.beat,
    ...audienceOf(event),
  };
  try {
    if (!event.fieldsJson.length)
      throw new Error('Raw record payload unavailable; no Struct fallback.');
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(
      event.fieldsJson
    );
    const fields = parseRecordJSON(raw);
    if (!isRecordObject(fields))
      throw new Error('Raw record payload is not a JSON object.');
    return { ...identity, fields };
  } catch (error) {
    return {
      ...identity,
      fields: undefined,
      fieldsUnavailable: `Record payload unavailable: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

export function startRecordFeed(deps: RecordFeedDeps): RecordFeed {
  const controller = new AbortController();
  const signal = controller.signal;
  const limit = deps.limit ?? RECORD_MAX_ROWS;
  const whole = !Number.isFinite(limit);
  let buffer = bufferRecordRows({
    rows: deps.rows ?? [],
    symbols: deps.symbols,
    related: deps.related,
    incoming: [],
    limit,
  });
  let lastId = deps.afterId ?? buffer.rows[buffer.rows.length - 1]?.id ?? '';
  let notice: string | undefined = deps.notice;

  const publish = () => deps.onChange({ ...buffer, notice });

  const append = (events: readonly RecordEvent[]) => {
    const incoming: RecordRow[] = [];
    for (const event of events) {
      if (lastId !== '' && event.id <= lastId) continue; // already held
      incoming.push(toRecordRow(event));
      lastId = event.id;
    }
    if (incoming.length === 0) return;
    buffer = whole
      ? appendRecordRows(buffer, incoming)
      : bufferRecordRows({ ...buffer, incoming, limit });
    publish();
  };

  const restart = () => {
    // Exact behavior hashes remain valid across a gap. Legacy tables have
    // only a latest-per-scope identity, so stale ones cannot cross a restart.
    buffer = {
      rows: [],
      related: [],
      symbols: buffer.symbols.filter((row) => row.beat === 'behavior_config'),
    };
    lastId = '';
    notice = RECORD_AGED_OUT_NOTICE;
    publish();
  };

  const catchUp = async () => {
    for (;;) {
      const response = await deps.get(lastId, signal);
      if (signal.aborted) return;
      if (response.restarted) restart();
      append(response.events);
      // `more` is the only end signal: a page's length says nothing.
      if (!response.more || response.events.length === 0) return;
    }
  };

  const run = async () => {
    let attempt = 0;
    while (!signal.aborted) {
      let lagged = false;
      try {
        for await (const message of deps.stream(lastId, signal)) {
          if (message.item.case === 'event') {
            append([message.item.value]);
            attempt = 0;
          } else if (message.item.case === 'restarted') {
            restart(); // the replay that follows starts at the oldest beat
          } else if (message.item.case === 'lagged') {
            lagged = true;
            break;
          }
        }
        if (lagged) {
          await catchUp();
          attempt = 0;
          continue; // reopen from the newest id at once
        }
      } catch (error) {
        if (
          error instanceof ConnectError &&
          error.code === Code.PermissionDenied
        ) {
          notice = error.rawMessage;
          publish();
          return; // a disabled diagnostic surface is not a broken connection
        }
        // OUR abort is the only one that stops the loop (as in
        // useSessionEventStream). A server or proxy Canceled is a dropped
        // connection like any other: reconnect after the last id.
        if (signal.aborted) return;
      }
      if (signal.aborted) return;
      const delay = deps.retryDelayMs(attempt);
      attempt += 1;
      await new Promise<void>((resolve) => {
        const onAbort = () => {
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(() => {
          signal.removeEventListener('abort', onAbort);
          resolve();
        }, delay);
        signal.addEventListener('abort', onAbort, { once: true });
      });
    }
  };
  void run();

  return {
    stop: () => controller.abort(),
    lastId: () => lastId,
    snapshot: () => ({ ...buffer, notice }),
  };
}

/** The panel's two narrowings (R8): by act id and by beat name. */
export interface RecordFilter {
  readonly act: string;
  readonly beat: string;
}

export function filterRecord(
  rows: readonly RecordRow[],
  filter: RecordFilter
): readonly RecordRow[] {
  const act = filter.act.trim();
  const beat = filter.beat.trim();
  if (!act && !beat) return rows;
  return rows.filter(
    (row) => (!act || row.act === act) && (!beat || row.beat === beat)
  );
}
