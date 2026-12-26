import type { PresentationData, PresentationInfo, PresentationStore } from './store';

const databaseName = 'remoteai-presentations';
const index = 'presentations';
const bodies = 'files';
type ExpectedVersion = Pick<PresentationInfo, 'id' | 'version'>;
let connection: Promise<IDBDatabase> | undefined;

function database() {
  if (connection) return connection;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(index);
      request.result.createObjectStore(bodies);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = db.onversionchange = () => {
        if (connection === opening) connection = undefined;
        db.close();
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
  connection = opening;
  void opening.catch(() => { if (connection === opening) connection = undefined; });
  return opening;
}

async function transaction<T>(mode: IDBTransactionMode, start: (tx: IDBTransaction) => () => T) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction([index, bodies], mode);
    const result = start(tx);
    tx.oncomplete = () => {
      try { resolve(result()); }
      catch (error) { reject(error); }
    };
    tx.onabort = () => reject(tx.error);
  });
}

/** Wait for every version check before changing any object, including on recursive deletion. */
function mutate(scope: string, expected: ExpectedVersion[], apply: (tx: IDBTransaction) => void) {
  return transaction('readwrite', tx => {
    let remaining = expected.length;
    for (const { id, version } of expected) {
      const query = tx.objectStore(index).get([scope, id]);
      query.onsuccess = () => {
        const previous: PresentationInfo | undefined = query.result;
        if ((previous?.version ?? 0) !== version) return;
        if (--remaining === 0) apply(tx);
      };
    }
    return () => remaining === 0;
  });
}

function read(key: string[]) {
  return transaction<PresentationData | undefined>('readonly', tx => {
    const meta = tx.objectStore(index).get(key);
    const body = tx.objectStore(bodies).get(key);
    return () => {
      const info: PresentationInfo | undefined = meta.result;
      if (!info) return;
      const bytes: Uint8Array | null = body.result ?? null;
      if ((bytes !== null && !(bytes instanceof Uint8Array)) || (bytes?.length ?? 0) !== info.size) {
        throw new Error('Missing presentation content');
      }
      return { info, bytes };
    };
  });
}

/** The library can list titles without materializing any of the slide packages. */
export function browserPresentations(scope: string): PresentationStore {
  let channel: BroadcastChannel | undefined;
  function announce(committed: boolean) {
    // A blocked notification must not turn a committed write into an apparent save failure.
    if (committed && channel) {
      try { channel.postMessage('changed'); }
      catch { channel.close(); channel = undefined; }
    }
    return committed;
  }
  return {
    list: () => transaction('readonly', tx => {
      const query = tx.objectStore(index).getAll(IDBKeyRange.bound([scope], [scope, []]));
      return () => query.result as PresentationInfo[];
    }),
    read: id => read([scope, id]),
    write(info, bytes) {
      const key = [scope, info.id];
      return mutate(scope, [{ id: info.id, version: info.version - 1 }], tx => {
        tx.objectStore(index).put(info, key);
        if (bytes !== undefined) tx.objectStore(bodies).put(bytes, key);
      }).then(announce);
    },
    removeBatch(rows) {
      if (!rows.length) return Promise.resolve(true);
      return mutate(scope, rows, tx => {
        for (const { id } of rows) {
          tx.objectStore(index).delete([scope, id]);
          tx.objectStore(bodies).delete([scope, id]);
        }
      }).then(announce);
    },
    watch(changed) {
      try { channel = new BroadcastChannel(databaseName + ':' + scope); }
      catch { return () => {}; }
      channel.onmessage = event => { if (event.data === 'changed') changed(); };
      return () => { channel?.close(); channel = undefined; };
    },
  };
}
