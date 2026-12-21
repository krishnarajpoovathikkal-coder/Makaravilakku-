/** Chooses the backend (Firebase, or browser-only demo) and exposes auth, images and push. */
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, setDoc, serverTimestamp, type Firestore } from 'firebase/firestore';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { CONFIGURED, DEMO, RECEIPT_STORAGE, VAPID_KEY, firebaseConfig } from '../config/env';
import { createFirestoreStore } from './firestoreStore';
import { createLocalStore } from './localStore';
import { randomId, type Store } from './store';

export interface Account { uid: string; email: string; admin: boolean; allowed: boolean; memberId?: string }

export interface Backend {
  store: Store;
  watchAuth(cb: (a: Account | null) => void): () => void;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  uploadBill(dataUrl: string): Promise<string>;
  billUrl(imageRef: string): Promise<string>;
  enablePush(memberId: string): Promise<void>;
}

function demoBackend(): Backend {
  let listener: (a: Account | null) => void = () => {};
  const account = () => (sessionStorage.getItem('demo-login') ? { uid: 'demo', email: 'demo', admin: true, allowed: true } : null);
  return {
    store: createLocalStore(localStorage),
    watchAuth(cb) { listener = cb; cb(account()); return () => {}; },
    async login() { sessionStorage.setItem('demo-login', '1'); listener(account()); },
    async logout() { sessionStorage.removeItem('demo-login'); listener(null); },
    async uploadBill(dataUrl) { return dataUrl; },
    async billUrl(r) { return r; },
    async enablePush() { throw new Error('Demo mode: push notifications ലഭ്യമല്ല'); },
  };
}

function firebaseBackend(): Backend {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  let db: Firestore;
  try {
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = initializeFirestore(app, {});
  }
  return {
    store: createFirestoreStore(db),
    watchAuth: (cb) =>
      onAuthStateChanged(auth, async (u) => {
        if (!u) return cb(null);
        // Only accounts with a users/{uid} document (created by hand in the console) may use the data.
        const snap = await getDoc(doc(db, 'users', u.uid)).catch(() => null);
        cb({ uid: u.uid, email: u.email ?? '', admin: snap?.data()?.role === 'admin', allowed: !!snap?.exists() && snap.data().active !== false, memberId: snap?.data()?.memberId });
      }),
    async login(email, password) { await signInWithEmailAndPassword(auth, email.trim(), password); },
    logout: () => signOut(auth),
    async uploadBill(dataUrl) {
      const id = randomId();
      if (RECEIPT_STORAGE === 'firestore') {
        if (dataUrl.length > 900_000) throw new Error('ചിത്രം വളരെ വലുതാണ്');
        await setDoc(doc(db, 'receipt_images', id), { dataUrl, createdAt: serverTimestamp() });
        return `fs:${id}`;
      }
      const path = `receipts/${id}.jpg`;
      await uploadBytes(ref(getStorage(app), path), await (await fetch(dataUrl)).blob(), { contentType: 'image/jpeg' });
      return path;
    },
    async billUrl(r) {
      if (r.startsWith('fs:')) return (await getDoc(doc(db, 'receipt_images', r.slice(3)))).data()?.dataUrl ?? '';
      return getDownloadURL(ref(getStorage(app), r));
    },
    async enablePush(memberId) {
      if (!VAPID_KEY || !(await isSupported())) throw new Error('ഈ ഫോണിൽ / browser-ൽ push notifications ലഭ്യമല്ല');
      if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notification അനുമതി ലഭിച്ചില്ല');
      const token = await getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: await navigator.serviceWorker.ready });
      const uid = auth.currentUser!.uid;
      await setDoc(doc(db, 'users', uid, 'devices', token.slice(-60)), { token, memberId, updatedAt: serverTimestamp() });
    },
  };
}

export const backend: Backend | null = DEMO ? demoBackend() : CONFIGURED ? firebaseBackend() : null;
