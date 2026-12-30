import { randomUUID } from '../../crypto/randomUUID';
import { failureCode, isProgress, type FingerprintTransport, type Progress,
  type Request, type Result, type Target } from './protocol';

const POLL_MS = 800;

function pause(signal: AbortSignal) {
  return new Promise<void>(resolve => {
    function wake() {
      clearTimeout(timer);
      signal.removeEventListener('abort', wake);
      resolve();
    }
    const timer = setTimeout(wake, POLL_MS);
    signal.addEventListener('abort', wake, { once: true });
  });
}

function stopped(): Progress {
  return { phase: 'cancelled', failure: null, samples: [], analysis: null };
}

interface Batch {
  transport: FingerprintTransport;
  signal: AbortSignal;
  disposed: AbortSignal;
  update: (result: Result) => void;
}

/** Never replay a paid start. Even a lost acknowledgement is followed only by a best-effort stop. */
async function runTarget({ transport, signal, disposed, update }: Batch, target: Target): Promise<Progress> {
  const runId = randomUUID();
  let progress: Progress = { ...stopped(), phase: 'running' };
  async function send(request: Request) {
    const reply = await transport.request<Progress>(request);
    if (!isProgress(reply)) throw new Error('disconnected');
    return reply;
  }
  let cancelling = false;
  update({ target, progress });
  try {
    progress = await send({ action: 'start', runId, target });
    while (progress.phase === 'running' || progress.phase === 'cancelling') {
      update({ target, progress });
      if (signal.aborted && !cancelling && progress.phase === 'running') {
        cancelling = true;
        progress = await send({ action: 'cancel', runId });
        continue;
      }
      if (disposed.aborted) return stopped();
      const wake = signal.aborted ? disposed : signal;
      await pause(wake);
      if (!wake.aborted) progress = await send({ action: 'status', runId });
    }
    return progress;
  } catch (error) {
    const failure = failureCode(error);
    if (failure === 'disconnected' && !cancelling) await send({ action: 'cancel', runId }).catch(() => undefined);
    return { ...stopped(), samples: progress.samples, phase: 'failed', failure };
  }
}

/** A single host runs one round at a time. Losing contact stops the rest of the batch. */
export async function runChecks(batch: Batch, targets: Target[]) {
  let stop = false;
  for (const target of targets) {
    const progress: Progress = stop || batch.signal.aborted ? stopped() : await runTarget(batch, target);
    batch.update({ target, progress });
    stop = progress.failure === 'disconnected' || progress.failure === 'busy' || progress.phase === 'cancelled';
  }
}
