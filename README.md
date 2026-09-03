# Gradeway

## Setup

```bash
npm install
cp .env.example .env
```

For now, .env's HAC_USERNAME/HAC_PASSWORD aren't actually read by
server.js — the login form in the browser is the real credential
path. Keep .env around for any local test scripts you still have
from the hac-sync folder.

## Run

```bash
npm start
```

Then open http://localhost:3000

## How syncing works

1. Click "Sync with HAC" on the Grades page.
2. First time (or after your session expires): a login form pops up.
   Enter your HAC username/password — the browser's password manager
   should offer to remember it for next time (autocomplete attributes
   are wired up for this).
3. The server logs into HAC, caches that session in memory (keyed to
   a random token stored as a cookie in your browser), and returns
   your parsed grades.
4. Every sync after that reuses the cached session — no re-login
   needed until it actually expires (currently assumed ~6 hours;
   server.js's SESSION_TTL_MS — adjust once we know HAC's real
   timeout from testing).
5. HAC-sourced classes (identified by having a `sectionKey`) get
   fully replaced on each sync. Classes you add manually (no
   sectionKey) are never touched by a sync — so you can layer
   "what-if" assignments on top of real synced classes between syncs,
   and they'll get cleared back to real data on the next sync.

## Structure

- `server.js` — Express app: serves `public/` + the `/api/sync` route
- `hac-client.js` — the HAC login/session client (unchanged from
  hac-sync)
- `services/parseClasswork.js` — HTML → structured course data
- `services/mapToGradeway.js` — structured data → Gradeway's classes
  shape
- `public/` — your existing frontend (index/grades/gpa/reminders
  .html, style.css, script.js)

## Known open items

- Dual-credit detection in `mapToGradeway.js` is unverified — none of
  the classes we've tested against were dual credit. Check it against
  a real one when you can.
- Session TTL (6 hours) is a guess, not measured against HAC's real
  timeout.
- Not yet deployed anywhere — this all still runs on localhost.
