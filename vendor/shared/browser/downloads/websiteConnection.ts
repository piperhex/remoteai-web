const FAILURE = 'client.downloads.browser.failed';

export class WebsiteConnectionError extends Error {
  constructor(cause?: unknown) { super(FAILURE, { cause }); }
}

export async function receiveWebsiteData<T>(signal: AbortSignal, operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) {
    signal.throwIfAborted();
    throw new WebsiteConnectionError(error);
  }
}

export async function checkWebsiteConnection(response: Response) {
  if (response.status !== 408 && response.status !== 429 && response.status < 500) return;
  await response.body?.cancel();
  throw new WebsiteConnectionError();
}
