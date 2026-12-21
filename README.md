# നെടിയവിള അമ്പലം – മകരവിളക്ക് ഉത്സവം 2027

Festival management app for the temple committee: offerings, partial and full receipts, cash ledger,
expenses with bill photos, material stock, member reports, deadline alerts, PDF/Excel export, activity log. PWA.

## Run locally

```bash
npm ci
npm run demo     # sample data, stays in your browser, no Firebase needed
npm run dev      # real Firebase (needs .env, see below)
npm test         # business-rule tests
npm run build && npm start
```

## Firebase setup (about 20 minutes)

1. [console.firebase.google.com](https://console.firebase.google.com) → **Add project**.
2. **Authentication** → Sign-in method → enable **Email/Password**. Under Users add:
   - the shared committee account (all 10 members use it), and
   - an admin account for the secretary/treasurer (recommended).
3. **Firestore Database** → Create database → production mode → region `asia-south1` (Mumbai).
4. **Required — allow the accounts.** In Firestore create collection `users` with one document per account,
   **document ID = the User UID** shown in Authentication:
   - committee: `role` (string) = `member`, `active` (boolean) = `true`
   - admin: `role` = `admin`, `active` = `true`


   **Recommended: one login per member.** Members can only edit or cancel what they entered themselves.
   With the shared login this is only a check inside the app: anyone can pick another name and get round it.
   To enforce it, create a user for each member in Authentication, and in that user's `users` document add
   `memberId` (string) = the document ID of that person in the `members` collection (add members first, with
   the admin account). That login is then fixed to that name, and the security rules enforce ownership.

   Without this an account can sign in but sees nothing. Only `admin` can manage members and settings.
   If you want the shared account to manage them too, give it `role: admin`.
5. Project settings → Your apps → **Web app** → copy the config values into `.env` (see `.env.example`).
6. Publish the rules:
   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore --project YOUR_PROJECT_ID
   ```
   (or paste `firestore.rules` into Firestore → Rules → Publish).
7. **Bill photos** — choose one:
   - `VITE_RECEIPT_STORAGE=storage` (Firebase Storage). Needs the **Blaze** pay-as-you-go plan (a billing card;
     there is still a no-cost allowance). Create the bucket, then `npx firebase-tools deploy --only storage`
     and accept the prompt that lets Storage rules read Firestore.
   - `VITE_RECEIPT_STORAGE=firestore` — works on the free Spark plan; photos are compressed and kept in Firestore.
8. **Push notifications** (optional): Project settings → Cloud Messaging → Web Push certificates → Generate →
   `VITE_FIREBASE_VAPID_KEY`.

## GitHub

```bash
git init && git add . && git commit -m "Nediyavila festival app"
git branch -M main
git remote add origin https://github.com/YOUR_USER/nediyavila-festival.git   # make it a PRIVATE repo
git push -u origin main
```

`.gitignore` excludes `.env` and service-account files. Never commit them.

## Hostinger deployment (Node.js Web App)

1. hPanel → Websites → **Create site** → **Web App** → connect GitHub → pick the repository, branch `main`.
2. Settings: Node **24**, build command `npm run build`, start command `npm start`, entry file `server/index.js`,
   output directory `dist`. Choose the Express/other Node preset rather than a static (Vite) preset, so that the server runs.
3. **Environment variables**: all `VITE_…` values from `.env.example`. Leave `VITE_DEMO_MODE=false`.
   `VITE_` values are baked in at build time, so **redeploy after changing them**.
4. Attach your domain and SSL (HTTPS is required for install and notifications).
5. Firebase → Authentication → Settings → **Authorized domains** → add your domain.

## Scheduled reminders

Reminders go out on the dates in Settings (7, 10, 12, 13, 14 January 2027) from 8 am India time.

1. Firebase → Project settings → Service accounts → **Generate new private key**.
2. `base64 -w0 key.json` → put the result in Hostinger as `FIREBASE_SERVICE_ACCOUNT_BASE64`
   (server-only secret). Delete the downloaded file.
3. Set `CRON_SECRET` to a long random string.
4. Shared hosting may put an idle app to sleep, so also add an external scheduler (e.g. cron-job.org or an
   hPanel cron job) running every 30 minutes:
   ```bash
   curl -X POST -H "x-cron-secret: YOUR_SECRET" https://your-domain/api/reminders/run
   ```
   Each date is sent only once however often it is called.
5. Each member opens 🔔 → **Push notification ഓണാക്കുക** on their own phone.
6. Check `https://your-domain/api/health` → `"reminders": true`.

In-app alerts work without any of this.

## First-day checklist (do this on the real site before real entries)

Use a **separate test Firebase project** for this if possible, because records can never be deleted.

- [ ] Login with the admin account, add the 10 members, open Settings and save once.
- [ ] Login with the committee account on two phones; select different members.
- [ ] Add a donor with a rice and a cash offering; see it appear on the other phone.
- [ ] Receive part of the rice, then the rest; receive the cash; confirm one income entry.
- [ ] Add an expense with a bill photo and open it on the other phone.
- [ ] Record material use; reverse a receipt; cancel an expense.
- [ ] Download one PDF and one Excel file on an Android phone.
- [ ] Turn on push, set a reminder date to today in Settings, call the reminder URL.

## Security and limits — read this

- **Member names are not authentication.** Everyone shares one login and can pick any name, so
  "created by / received by" is a record of what was selected, not proof. Change the password when someone
  leaves. Individual logins would be needed for real accountability.
- Rules block anonymous and unlisted accounts, block all deletes, and make the activity log append-only.
  A technically skilled person who holds the password could still alter fields by bypassing the app; the rules
  do not re-check every calculation.
- Saving needs internet (financial writes use transactions). Offline, previously loaded data is viewable.
- Search, filters and pagination run on the phone over the loaded records, which suits one festival's volume.
  The activity screen shows the latest 1500 entries; all are kept in Firestore.
- The free plan has a daily read quota; check Firestore → Usage during the busy days.
- Back up: download the Excel files regularly (e.g. every evening in January).

## Structure

```
src/domain     pure calculations (totals, stock, member report, deadline)
src/services   every write, as a transaction with its audit log
src/data       Firestore adapter, demo (browser) adapter, auth/images/push
src/pages      screens            src/components  shared UI
src/reports    PDF and Excel      server/         static hosting + reminders
firestore.rules, storage.rules    tests/
```

Font: Manjari (SIL Open Font License, `public/fonts/OFL.txt`).
