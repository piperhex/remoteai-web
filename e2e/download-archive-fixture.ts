import type { ArchiveProgress, DownloadOpenRequest } from '../../../shared/remote-chat/archiveDownload';
import { GuiToolUpdates, TOOL_UNWATCH, TOOL_WATCH } from '../../../shared/remote-chat/toolUpdates';

export function archiveHost() {
  let progress: ArchiveProgress = { phase: 'scanning', processedBytes: 0, totalBytes: 0,
    completedFiles: 0, totalFiles: 0 };
  let finished = false;
  let preparationId = '';
  let transferId = '';
  const subscribers = new Set<string>();
  const stats = { opens: 0, claims: 0, watching: 0 };
  const publish = () => {
    for (const watchId of subscribers) updates.receive({ watchId, data: { preparationId, progress, finished } });
  };
  const updates: GuiToolUpdates = new GuiToolUpdates(async body => {
    const watchId = String(body.watchId);
    if (body.operation === TOOL_UNWATCH) {
      subscribers.delete(watchId);
      stats.watching = subscribers.size;
      return {};
    }
    const input = body.input as Record<string, unknown>;
    if (body.operation !== TOOL_WATCH || input.operation !== 'guiArchiveProgress'
      || input.preparationId !== preparationId || input.transferId !== transferId) throw new Error('Invalid watch');
    subscribers.add(watchId);
    stats.watching = subscribers.size;
    publish();
    return { watching: true };
  });
  updates.setConnected(true);
  return {
    stats, watch: updates.watch,
    open(request: DownloadOpenRequest) {
      stats.opens++;
      if (request.prepare) {
        preparationId = crypto.randomUUID();
        transferId = request.transferId;
        return { preparationId, progress, push: true };
      }
      stats.claims++;
      if (!finished || request.preparationId !== preparationId || request.transferId !== transferId) {
        throw new Error('Unexpected file claim');
      }
    },
    update(next: ArchiveProgress) { progress = next; publish(); },
    finish() { finished = true; publish(); },
  };
}
