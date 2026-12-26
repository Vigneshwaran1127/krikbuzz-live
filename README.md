# Krikbuzz Live

Follow Chennai Comets and Mumbai Waves through a continuous **simulated** T20. See every delivery, predict an upcoming over, chat with fans and ask questions grounded in the stored scorecard. No external cricket feed is used.

[Source](https://github.com/Vigneshwaran1127/krikbuzz-live) · [API](API.md) · [Design](ARCHITECTURE.md) · [Test evidence](TEST_REPORT.md) · [Deployment](DEPLOYMENT.md) · [Walkthrough](WALKTHROUGH.md) · [AI assistance](AI_USAGE_LOG.md)

**Public application URL pending.** The local address is [localhost:3000](http://localhost:3000). The competition requires HTTPS, WSS, durable storage and continuous operation through 31 January 2027. Only local results have been verified. See the [requirements matrix](REQUIREMENTS.md).

![The simulated match centre on a desktop](docs/match.jpg)

[Mobile screenshot](docs/mobile.jpg)

## Try it

1. Open the homepage. The public demo starts automatically. A green LIVE label refers to the simulator. Open Scorecard for both innings or Commentary to page back through history.
2. Select **Join free** with a new email and a password of 8–72 bytes containing letters and digits. Everyone who signs up is a fan. The display name is public. No email verification is performed. Use a unique password.
3. Pick an over total before its first delivery, then lock it. Exact picks earn 10 points, adjacent picks 3. Match history, accuracy and cumulative rank are under Leaderboard.
4. Open Fan zone on mobile. Chat is public and requires sign-in and working moderation. Messages are sent to Google for classification. Avoid sensitive information. Ask the Match is public. Try “Who is the top scorer?” or “How many balls remain?”
5. Profile contains logout, optional wicket alerts and simulator controls for provisioned admins only.

## Run locally

Use Node 24.14+ with built-in SQLite and npm. Development was tested on Windows with Node 26.13.1. Install from the lockfile.

```sh
npm ci
npm run build
npm start
```

Without an environment file the server binds to 127.0.0.1, stores data under `data/` and generates a temporary signing secret. To preserve sessions and enable AI, copy `.env.example` to `.env` once, configure a random persistent JWT secret and supply a free-tier Gemini key from [AI Studio](https://aistudio.google.com/apikey). Keep credentials local. No database installation or Atlas account is required. The database and indexes are created on first start. Run only one process per file.

`npm run dev` builds the frontend once and watches the server. Rebuild after frontend edits. See [configuration and operational limits](DEPLOYMENT.md) for the optional administrator, push keys, production origin, quota controls and portable Docker setup.

## Design at a glance

- React and TypeScript with Vite, Inter, Barlow Condensed, Lucide and responsive CSS. Local tab state keeps the public score and socket alive when switching panels.
- Express 5, Zod, bcrypt, JWT, Helmet, native WebSocket frames via ws and SQLite transactions. One write commits a delivery, its score snapshot and any settlement together.
- Gemini 3.1 Flash-Lite generates constrained commentary for equivalent outcomes, moderates chat and selects verified facts for answers and three-part innings recaps. A score-only fallback remains visible when AI is unavailable. Unmoderated chat fails closed.
- The offline shell shows a time-stamped stale score until synchronization. Speech recognition and Web Push depend on browser support, user consent and server configuration. Real device delivery remains unverified.

## Verify changes

```sh
npm run format
npm run check
npm test
npm run build
npm run browser
npm run load
npm run secrets
```

Browser tests use installed Chrome on Windows. On other platforms install Chromium with `npx playwright install chromium`. Playwright starts its own local fixture on port 4318. The load script starts its own disposable service unless supplied a URL. With the application already running, `npm run smoke` checks the public contract. `npm run gemini` explicitly spends up to five free-tier requests against fictional test inputs in a separate in-memory database. Normal automated tests have no provider cost.

## Review before release

All competition marks require a verified public deployment. Hosting is outstanding. No distributed Redis support, full ICC rulebook, production push delivery, long-duration uptime or 100,000-client capacity is claimed. Next priorities are deployment verification, off-host backups and a shared event transport if measured demand justifies it.

Keep .env, logs and database files private. Bearer tokens in browser storage are accessible to same-origin scripts. Avoid untrusted scripts, use TLS, set the exact public origin and review reverse-proxy settings. The automated checks reduce risk and do not certify security. The candidate must personally review the code and submit the final URLs.
