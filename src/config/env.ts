const e = import.meta.env;

export const DEMO = e.VITE_DEMO_MODE === 'true';
export const RECEIPT_STORAGE: 'storage' | 'firestore' = e.VITE_RECEIPT_STORAGE === 'firestore' ? 'firestore' : 'storage';
export const VAPID_KEY: string = e.VITE_FIREBASE_VAPID_KEY ?? '';

export const firebaseConfig = {
  apiKey: e.VITE_FIREBASE_API_KEY as string,
  authDomain: e.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: e.VITE_FIREBASE_PROJECT_ID as string,
  storageBucket: e.VITE_FIREBASE_STORAGE_BUCKET as string,
  messagingSenderId: e.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
  appId: e.VITE_FIREBASE_APP_ID as string,
};
export const CONFIGURED = !!(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
