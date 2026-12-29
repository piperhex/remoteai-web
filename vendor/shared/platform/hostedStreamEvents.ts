import { openHostedEvents } from './hostedEvents';
import { STREAM_CLOSED, StreamFailure, type StreamIdentity, type StreamPoll } from './hostedStreamRequest';

const MAX_STREAMS = 64;
interface Reader extends StreamIdentity { cursor: number }
interface Reply { id: string; poll?: StreamPoll<unknown>; error?: string }
interface Pending {
  reader: Reader;
  resolve(value: StreamPoll<unknown>): void;
  reject(reason: unknown): void;
  detach(): void;
}

const readers = new Map<string, Pending>();
let socket: ReturnType<typeof openHostedEvents> | undefined;
let scheduled: ReturnType<typeof setTimeout> | undefined;
let rotation = 0;

function subscribe() {
  const streams = [...readers.values()].map(item => item.reader).sort((a, b) => a.id.localeCompare(b.id));
  // Rotate priority so a channel producing large frames cannot starve another's bounded output.
  if (streams.length) streams.push(...streams.splice(0, rotation++ % streams.length));
  return { channel: 'streams' as const, streams };
}

function disconnected(retry: boolean) {
  socket = undefined;
  clearTimeout(scheduled);
  scheduled = undefined;
  for (const item of readers.values()) {
    item.detach();
    item.reject(new StreamFailure(STREAM_CLOSED, retry));
  }
  readers.clear();
}

function receive(data: unknown) {
  if (!Array.isArray(data) || data.length > MAX_STREAMS) throw new StreamFailure(STREAM_CLOSED);
  const seen = new Set<string>();
  for (const reply of data as Reply[]) {
    if (!reply || typeof reply.id !== 'string' || seen.has(reply.id)) throw new StreamFailure(STREAM_CLOSED);
    seen.add(reply.id);
    const item = readers.get(reply.id);
    // Membership changes can cross a batch for the previous selection.
    if (!item) continue;
    if (!reply.error && !Array.isArray(reply.poll?.events)) throw new StreamFailure(STREAM_CLOSED);
    if (reply.poll && !reply.poll.closed && !reply.poll.retry && !reply.poll.events.length) continue;
    item.detach();
    readers.delete(reply.id);
    if (reply.error) item.reject(new StreamFailure(reply.error));
    else item.resolve(reply.poll!);
  }
  acknowledge();
}

// Consumers advance cursors synchronously before the next task. One ACK covers all of them and
// any readers that joined or left in the same turn. No traffic is sent during idle periods.
function acknowledge() {
  if (scheduled !== undefined) return;
  scheduled = setTimeout(() => {
    scheduled = undefined;
    if (!readers.size) { socket?.close(); socket = undefined; return; }
    if (socket) socket.update();
    else socket = openHostedEvents({ subscribe, batch: receive, disconnected });
  }, 0);
}

export function nextHostedEvents(reader: Reader, signal: AbortSignal): Promise<StreamPoll<unknown>> {
  if (signal.aborted || readers.size >= MAX_STREAMS || readers.has(reader.id)) {
    return Promise.reject(new StreamFailure(STREAM_CLOSED));
  }
  return new Promise((resolve, reject) => {
    const cancel = () => {
      readers.delete(reader.id);
      reject(new StreamFailure(STREAM_CLOSED));
      if (readers.size) { acknowledge(); return; }
      clearTimeout(scheduled);
      scheduled = undefined;
      socket?.close();
      socket = undefined;
    };
    signal.addEventListener('abort', cancel, { once: true });
    readers.set(reader.id, { reader, resolve, reject, detach: () => signal.removeEventListener('abort', cancel) });
    acknowledge();
  });
}
