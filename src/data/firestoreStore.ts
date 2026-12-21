import { collection, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, Timestamp, type Firestore } from 'firebase/firestore';
import { randomId, type Store } from './store';

const plain = (data: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v instanceof Timestamp ? v.toMillis() : v]));

export function createFirestoreStore(db: Firestore): Store {
  return {
    newId: randomId,
    now: () => serverTimestamp(),
    subscribe(col, cb, onError) {
      const ref = col === 'activity_logs' ? query(collection(db, col), orderBy('at', 'desc'), limit(1500)) : collection(db, col);
      return onSnapshot(
        ref,
        (snap) => cb(snap.docs.map((d) => ({ ...plain(d.data({ serverTimestamps: 'estimate' })), id: d.id })) as never),
        onError,
      );
    },
    transaction: (fn) =>
      runTransaction(db, (t) => {
        const read = async (col: string, id: string) => {
          const s = await t.get(doc(db, col, id));
          return (s.exists() ? { ...plain(s.data()), id: s.id } : null) as never;
        };
        return fn({
          get: read,
          getRaw: read,
          set: (col, id, data) => void t.set(doc(db, col, id), { ...data, id }),
          update: (col, id, patch) => void t.update(doc(db, col, id), patch as never),
        });
      }),
  };
}
