// Store only timing and a per-mount ID. Reloading or showing the pet starts a fresh interval.
const DELIVERY_KEY = 'remoteai:companion-pet-reminder-delivery';
const MINUTE_MS = 60_000;
const CLOCK_SKEW_MS = 1_000;

interface Delivery {
  at: number;
  owner: string;
}

function lastDelivery(): Delivery | undefined {
  try {
    const saved = localStorage.getItem(DELIVERY_KEY);
    if (!saved) return;
    const stamp: Delivery = JSON.parse(saved);
    // Clocks in different renderers can be rounded differently. Don't reject a just-written stamp.
    if (Number.isSafeInteger(stamp.at) && stamp.at > 0 && stamp.at <= Date.now() + CLOCK_SKEW_MS
      && typeof stamp.owner === 'string') return stamp;
  } catch { /* Invalid or unavailable storage must not disable local reminders. */ }
}

function recordDelivery(stamp: Delivery) {
  try { localStorage.setItem(DELIVERY_KEY, JSON.stringify(stamp)); }
  catch { /* Keep reminding this window if storage has become read-only. */ }
}

// Web Locks are unavailable on plain HTTP. A readwrite transaction on the same store is also
// exclusive across windows. Its store stays empty, the delivery stamp lives only in localStorage.
async function withTransaction(deliver: () => void) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DELIVERY_KEY, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('lock');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('lock', 'readwrite');
      transaction.objectStore('lock').count().onsuccess = () => deliver();
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { database.close(); }
}

async function withDeliveryLock(deliver: () => void) {
  let started = false;
  const run = () => { started = true; deliver(); };
  try {
    const locks = navigator.locks;
    if (locks) return await locks.request(DELIVERY_KEY, run);
  } catch (error) {
    if (started) throw error;
  }
  try {
    if (globalThis.indexedDB) return await withTransaction(run);
  } catch (error) {
    if (started) throw error;
  }
  // Storage events can still reconcile windows when both coordination APIs are disabled.
  deliver();
}

interface ReminderTarget {
  ready: () => boolean;
  show: () => void;
  clear: () => void;
}

export function schedulePetReminders(minutes: number, target: ReminderTarget) {
  const interval = minutes * MINUTE_MS;
  const owner = Math.random().toString(36).slice(2);
  let timer: number;
  let active = true;
  let pending = false;
  let due = false;

  const schedule = (stamp?: Delivery) => {
    due = false;
    if (stamp && stamp.owner !== owner) target.clear();
    const wait = stamp ? Math.max(0, stamp.at + interval - Date.now()) : interval;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { due = true; resume(); }, wait);
  };
  const ready = () => active && due && !document.hidden && !document.fullscreenElement && target.ready();
  const deliver = () => {
    // Visibility can change again before the browser signals transaction completion.
    pending = false;
    if (!ready()) return;
    // Another window may have delivered while we waited for the lock or for fullscreen to end.
    const last = lastDelivery();
    if (last && last.at + interval > Date.now()) return schedule(last);
    const stamp = { at: Date.now(), owner };
    recordDelivery(stamp);
    target.show();
    schedule(stamp);
  };
  function resume() {
    if (pending || !ready()) return;
    pending = true;
    void withDeliveryLock(deliver);
  }
  const sync = (event: StorageEvent) => {
    if (event.key !== DELIVERY_KEY) return;
    const stamp = lastDelivery();
    if (stamp && stamp.owner !== owner) schedule(stamp);
  };
  schedule();
  window.addEventListener('storage', sync);
  document.addEventListener('visibilitychange', resume);
  document.addEventListener('fullscreenchange', resume);
  return {
    resume,
    stop() {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('storage', sync);
      document.removeEventListener('visibilitychange', resume);
      document.removeEventListener('fullscreenchange', resume);
    },
  };
}
