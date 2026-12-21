/** Storage-neutral interface. Firestore is used in production, localStorage in demo mode and tests. */
import type { CollectionName, Collections } from '../types';

export interface Tx {
  get<K extends CollectionName>(col: K, id: string): Promise<Collections[K] | null>;
  /** Extra document that is not one of the typed collections (e.g. the stock guard). */
  getRaw(col: string, id: string): Promise<Record<string, unknown> | null>;
  set(col: string, id: string, data: object): void;
  update(col: string, id: string, patch: object): void;
}

export interface Store {
  subscribe<K extends CollectionName>(col: K, cb: (rows: Collections[K][]) => void, onError: (e: Error) => void): () => void;
  /** All reads must happen before the first write (Firestore rule). */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  newId(): string;
  /** Server timestamp marker. */
  now(): unknown;
}

export const randomId = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => chars[b % chars.length]).join('');
};
