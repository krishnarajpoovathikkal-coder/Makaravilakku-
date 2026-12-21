/** Demo-mode store: data stays in this browser only. */
import { randomId, type Store, type Tx } from './store';

type DB = Record<string, Record<string, Record<string, unknown>>>;

export function createLocalStore(storage: Pick<Storage, 'getItem' | 'setItem'>, key = 'nediyavila-demo-2'): Store {
  const load = (): DB => JSON.parse(storage.getItem(key) || '{}');
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === key && emit());
  let queue: Promise<unknown> = Promise.resolve();

  return {
    newId: randomId,
    now: () => Date.now(),
    subscribe(col, cb) {
      const run = () => cb(Object.values(load()[col] ?? {}) as never);
      listeners.add(run);
      queueMicrotask(run);
      return () => void listeners.delete(run);
    },
    transaction<T>(fn: (tx: Tx) => Promise<T>) {
      const exec = async () => {
        const writes: ((db: DB) => void)[] = [];
        const read = (col: string, id: string) => {
          if (writes.length) throw new Error('Read after write inside a transaction');
          return (load()[col]?.[id] ?? null) as never;
        };
        const result = await fn({
          get: async (col, id) => read(col, id),
          getRaw: async (col, id) => read(col, id),
          set: (col, id, data) => writes.push((db) => { (db[col] ??= {})[id] = { ...data, id }; }),
          update: (col, id, patch) => writes.push((db) => {
            if (!db[col]?.[id]) throw new Error('Record not found');
            Object.assign(db[col][id], patch);
          }),
        });
        const db = load();
        writes.forEach((w) => w(db));
        storage.setItem(key, JSON.stringify(db));
        emit();
        return result;
      };
      const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
      const next = queue.then(() => (locks ? locks.request(key, exec) : exec()));
      queue = next.catch(() => {});
      return next as Promise<T>;
    },
  };
}
