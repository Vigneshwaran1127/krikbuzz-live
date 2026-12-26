# Krikbuzz Live handoff

Updated 27 December 2026 IST. [Public application](https://krikbuzz-live.129-153-124-89.sslip.io) · [Submission](SUBMISSION.md) · [Coverage](REQUIREMENTS.md) · [Plan](PLAN.md)

## Current status

Deployed from GitHub release a5ae796 to Oracle Always Free. The owner must personally review and submit both stable URLs by 23:59 IST on 27 December. The internal target remains 21:00 IST. Keep the service online through January 31 and follow [the runbook](DEPLOYMENT.md). No billing upgrade, form submission or attestation.

## Completed

- 02:04 — Empty project inspected, Git initialized on main, tools and deployment constraints checked.
- 02:09 — Persistent scoring, prediction locking, exclusive ownership and socket replay passed ten initial checks.
- 02:17 — API, authentication and AI integration checked. Free-tier settings and real model inventory verified without printing credentials.
- 02:23 — Created public [krikbuzz-live](https://github.com/Vigneshwaran1127/krikbuzz-live). Verified eligible creation date. Local origin points at the lowercase URL.
- 02:27 — Compiled the full client and verified six requested viewport widths. First source push succeeded.
- 02:36 — PWA, optional push and speech, delivery recovery and deployment files pushed. Compiled service launched on http://localhost:3000 using ignored .env and data/krikbuzz.sqlite. Check /api/health before starting another server.
- 02:45 — All 25 Node tests and 11 Playwright tests passed. Two 50-socket runs had zero missing, repeated or out-of-order deliveries and p95 of 9 ms locally. The running scoreboard reached seq 202 with all latest 50 lines marked AI. Auth, API, moderation, grounding, offline, recovery, load and real provider outcomes recorded in [TEST_REPORT.md](TEST_REPORT.md). Project docs, screenshots, [walkthrough](WALKTHROUGH.md) and [submission draft](SUBMISSION.md) prepared.
- 03:30 — Provisioned the dedicated Phoenix VM. Added privacy, quota and resource monitoring, tighter validation, supervised restart and live backups. Checked history and dependencies.
- 03:35–03:45 — Verified public API, roles, WSS, settlement, moderation, grounded AI, summaries, six Chrome widths, restart recovery and a private off-host copy. Stopped the redundant local simulator to conserve shared quota. Local rerun passed 28 Node and 11 browser tests. See [the report](TEST_REPORT.md).

- 03:52–04:03 — Reproduced the latency spike, tested shared-address pacing and isolated the live ball from compressed scoreboard frames. Verified a fresh backup at seq 729, switched the existing VM to the new GitHub build and checked health. Local tests passed with and without WebSocket compression.

- 04:08 — Three extended 50-client public tests on a5ae796 passed. The maximum was 572 ms across 2,463 live receipts and all 90 missed frames replayed. See [the report](TEST_REPORT.md) for the baseline, intermediate results, measurement uncertainty and local regression checks.

## Remaining limitations

The earlier releases occasionally exceeded one second. The latest tests cover one external network. A controlled restart briefly interrupted cadence. The free VM could be reclaimed, and the public name depends on DNS and an unchanged IP. Chat is unavailable when moderation cannot run. Real device push and microphone behavior, Docker execution, distributed gateways and uptime through the future judging period are unverified. Follow [the teardown guide](SHUTDOWN.md) after the event.
