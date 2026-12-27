# Krikbuzz Live handoff

Updated 27 December 2026 IST. [Public application](https://krikbuzz-live.129-153-124-89.sslip.io) · [Submission](SUBMISSION.md) · [Coverage](REQUIREMENTS.md) · [Plan](PLAN.md)

## Submission candidate · 27 December 2026 IST

- Made local monotonic timing permanent with per-process clock probes, kept raw diagnostics and public calibration, and enforced the public calibrated latency bound. Added a bounded retry for unresolved local commentary. [Results](TEST_REPORT.md) and [raw evidence](docs/monotonic-timing.json) include skew, restart, replay and failure checks.
- All 44 Node and 12 Chrome cases passed. Extended 50-client live max 63.6772 ms, 230 replay receipts, no sequence errors. Short restart gaps peaked at 2091.037 ms. The long outage **missed** at 4141.604 ms. Local benchmark 900 verified generations, zero score fallbacks, 72 forms. Persistent fault tests used explicit score fallbacks.
- A read-only VM check confirmed a5ae796, TICK_MS=2500 and RestartUSec=3s. The [release plan](DEPLOYMENT.md) requires switching both settings after approval. No push, deployment, install, submission or production data changes. The candidate remains unverified on the public network.

## Development cadence verification · 27 December 2026 IST

Only the development environment's TICK_MS changed. The compiled configuration and each temporary service reported 1800 ms. The production copy remained byte-identical at 2500 ms. [Test evidence](TEST_REPORT.md) records a failed wall-clock assertion and a separate monotonic measurement. No deployment or remote access.

## Local release review · 27 December 2026 IST

- Confirmed no matching residual test processes or listeners before or after review. Both local private copies set 2500 ms at that time. No remote configuration was accessed. Verify the 1800 ms release setting before accepting the candidate.
- Bounded HTTP drain, corrected health and added effective cadence metrics. The revised restart harness waits for natural exit. At that stage gaps were 1923, 2602, 2661 and 4638 ms including the deliberate outage. Across those two runs, 1,440 live receipts peaked at 139 ms and 260 missed balls replayed correctly.
- All 39 Node and 12 Chrome tests passed. Independent scoring checks passed for 900 generated lines, but only 72 normalized forms appeared. See [review results](TEST_REPORT.md) and [raw data](docs/round2-review.json). No publication or live testing.

## Local follow-up · 27 December 2026 IST

- Investigated the seq 98 gap and fallback history using only local evidence. Tested the scheduler at 2.5 s and observed short restart misses, then moved the default to 1.8 s. The ignored production copy still specifies 2.5 s. No private settings were edited.
- Added the local neural worker, exact outcome validation, separate labels, ordered commentary and replay queues, revised browser recovery and worker-owned test teardown. No model downloads or package changes to dependencies.
- 37 Node tests and 12 browser cases passed. The [local report](TEST_REPORT.md) records 900 generated lines, five cold processes, two forced fallback cases, normal and extended restart trials including two long cadence misses. See [raw measurements](docs/round2-local.json).
- Pending review of [deployment and rollback](DEPLOYMENT.md). Nothing pushed, deployed or retested remotely. Real-device tests, multi-hub Redis and ongoing operations remain outstanding.

## Last recorded public status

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
