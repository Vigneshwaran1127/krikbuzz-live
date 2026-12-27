# Krikbuzz Live

Follow Chennai Comets and Mumbai Waves through a continuous **simulated** T20. See every delivery, predict an upcoming over, chat with fans and ask questions grounded in the stored scorecard. No external cricket feed is used.

[Source](https://github.com/Vigneshwaran1127/krikbuzz-live) · [API](API.md) · [Design](ARCHITECTURE.md) · [Test evidence](TEST_REPORT.md) · [Deployment](DEPLOYMENT.md) · [Walkthrough](WALKTHROUGH.md) · [AI assistance](AI_USAGE_LOG.md)

**[Open the public match centre](https://krikbuzz-live.129-153-124-89.sslip.io)** · [Health](https://krikbuzz-live.129-153-124-89.sslip.io/api/health) · [Competition coverage](REQUIREMENTS.md) · [Security and privacy](SECURITY.md) · [Shutdown](SHUTDOWN.md)

The public service uses an Oracle Cloud Always Free VM, Caddy for HTTPS and WSS, and SQLite on a persistent 50 GB boot volume. It is configured to run independently of the developer computer through 31 January 2027. Future uptime depends on the free VM and DNS service.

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

Without an environment file the server binds to 127.0.0.1, stores data under `data/` and generates a temporary signing secret. To preserve sessions and enable remote moderation, Ask assistance and recap selection, copy `.env.example` to `.env` once, configure a random persistent JWT secret and supply a free-tier Gemini key from [AI Studio](https://aistudio.google.com/apikey). Keep credentials local. No database installation or Atlas account is required. The database and indexes are created on first start. Run only one process per file.

`npm run dev` builds the frontend once and watches the server. Rebuild after frontend edits. See [configuration and operational limits](DEPLOYMENT.md) for the production origin, optional administrator, backup and quota controls.

## Design at a glance

- React and TypeScript with Vite, Inter, Barlow Condensed, Lucide and responsive CSS. Local tab state keeps the public score and socket alive when switching panels.
- Express 5, Zod, bcrypt, JWT, Helmet, native WebSocket frames via ws and SQLite transactions. One write commits a delivery, its score snapshot and any settlement together.
- A small local neural language model samples wording for each delivery. Phrases can repeat. A separate check verifies the outcome before the server inserts player names. A failed generation leaves an explicitly labeled score fallback. Gemini 3.1 Flash-Lite moderates chat and selects verified facts for answers and three-part recaps. Chat fails closed.
- The offline shell shows a time-stamped stale score until synchronization. Speech recognition and Web Push depend on browser support, user consent and server configuration. Real device delivery remains unverified.

## Verify changes

```sh
npm run format
npm run check
npm test
npm run build
npm run browser
npm run load
npm run load -- --restarts --extended --detail
npm run commentary
npm run cold
npm run secrets
```

For the local development setting append `--dev-cadence` to the extended restart command. It reads only TICK_MS and requires 1800. Local elapsed times use monotonic clocks, with before/after IPC probes for each child. Raw wall-clock readings remain in the report. Remote runs use epoch timestamps. Only an authorized `--clock` run against the configured HTTPS origin tests calibrated public latency and its upper bound. Never use restart flags against a URL.

Browser tests use installed Chrome on Windows. On other platforms install Chromium with `npx playwright install chromium`. Playwright owns an in-memory fixture on an ephemeral loopback port. Build first for the compiled restart and cold-start checks. The load script starts its own disposable service unless supplied a URL. With the application already running, `npm run smoke` checks the public contract. `npm run gemini` explicitly spends up to four free-tier requests against fictional test inputs in a separate in-memory database. Normal automated tests have no provider cost.

## Local candidate, awaiting approval

The source default is now 1.8 seconds. Explicit configuration wins, including the previous 2.5-second release setting. See [the local measurements](TEST_REPORT.md) and [release and rollback plan](DEPLOYMENT.md). Historical public tests below cover earlier code. A read-only VM check on 27 December confirmed a5ae796 still ran at 2.5 seconds. The candidate needs public verification after deployment.

## What we verified

On 27 December, production checks covered the mandatory routes, role enforcement, fan actions, AI responses, responsive screens and a service restart. With 50 WSS connections and 10 reconnects, all clients recovered the full sequence. After the WebSocket update, all 2,463 live receipts across three external runs were under one second. The slowest estimate was 572 ms. [Measurements and limitations](TEST_REPORT.md) distinguish this from same-machine timings.

Free Gemini capacity is shared. Earlier releases reused validated AI wording. Chat pauses if moderation cannot run. The simulator uses simplified rules. Distributed Redis, physical device push and real microphone support have no production verification.

Keep .env, logs and database files private. Bearer tokens in browser storage are accessible to same-origin scripts. Avoid untrusted scripts, use TLS, set the exact public origin and review reverse-proxy settings. The automated checks reduce risk and do not certify security. The candidate must personally review the code and submit the final URLs.
