// Serves the built app and sends the deadline reminders.
import express from 'express';
import compression from 'compression';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { composeReminder, isDue, istNow } from './reminder.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const app = express();
app.disable('x-powered-by');
app.use(compression());
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
  next();
});

// ---- Reminders (optional: needs FIREBASE_SERVICE_ACCOUNT_BASE64, a server-only secret) ----
let firebase = null;
async function initFirebase() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!encoded) return console.log('Reminders off: FIREBASE_SERVICE_ACCOUNT_BASE64 not set');
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore');
  const { getMessaging } = await import('firebase-admin/messaging');
  initializeApp({ credential: cert(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'))) });
  firebase = { db: getFirestore(), FieldValue, messaging: getMessaging() };
  console.log('Reminders on');
}

async function runReminders() {
  if (!firebase) return 'disabled';
  const { db, FieldValue, messaging } = firebase;
  const settings = (await db.doc('settings/app').get()).data() ?? {};
  const deadline = settings.deadline ?? '2027-01-14';
  const dates = settings.reminderDates ?? ['2027-01-07', '2027-01-10', '2027-01-12', '2027-01-13', '2027-01-14'];
  if (!isDue(dates)) return 'not due';
  const { date } = istNow();
  const ref = db.doc(`notifications/${date}`);
  if ((await ref.get()).exists) return 'already sent';
  const [offerings, members, devices] = await Promise.all([db.collection('offerings').get(), db.collection('members').get(), db.collectionGroup('devices').get()]);
  const msg = composeReminder(offerings.docs.map((d) => d.data()), members.docs.map((d) => d.data()), deadline, date);
  if (!msg) return 'nothing pending';
  // create() fails if another process got here first, so each date is sent once.
  try { await ref.create({ ...msg, id: date, createdAt: FieldValue.serverTimestamp() }); }
  catch { return 'already sent'; }
  const tokens = devices.docs.map((d) => d.data().token).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 500) {
    const batch = tokens.slice(i, i + 500);
    const result = await messaging.sendEachForMulticast({ tokens: batch, data: { ...msg, tag: date }, webpush: { headers: { Urgency: 'high', TTL: '43200' } } });
    console.log(`Reminder ${date}: ${result.successCount} sent, ${result.failureCount} failed`);
  }
  return 'sent';
}

const safely = () => runReminders().catch((e) => { console.error('Reminder failed:', e.message); return 'error'; });

// For an external scheduler, in case the host puts an idle app to sleep.
app.post('/api/reminders/run', async (req, res) => {
  const secret = process.env.CRON_SECRET ?? '';
  const given = req.get('x-cron-secret') ?? '';
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return res.sendStatus(403);
  res.json({ result: await safely() });
});
app.get('/api/health', (req, res) => res.json({ ok: true, reminders: !!firebase }));

app.use(express.static(root, {
  setHeaders: (res, file) => res.set('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'),
}));
app.use((req, res) => (req.method === 'GET' && !path.extname(req.path) ? res.sendFile(path.join(root, 'index.html')) : res.sendStatus(404)));

app.listen(process.env.PORT || 3000, () => console.log(`Listening on ${process.env.PORT || 3000}`));
initFirebase()
  .then(() => { void safely(); setInterval(safely, 15 * 60 * 1000); })
  .catch((e) => console.error('Firebase admin init failed:', e.message));
