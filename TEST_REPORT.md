# Verification record

## WebSocket update, 27 December 2026 IST

[Live release a5ae796](https://github.com/Vigneshwaran1127/krikbuzz-live/tree/a5ae796b83613cb35845ad18f556cd94cc544842) · [All follow-up measurements](docs/websocket-runs.json) · [How delivery works](ARCHITECTURE.md)

**2,463 of 2,463 live receipts were under one second on the current release.** Each run used 50 simultaneous public WSS clients on one external Windows machine, with ten reconnecting after at least three deliveries. Across the final three runs, 2,100 observations were from balls received live by all 50 together. The other live observations include the 40 clients that stayed connected during the reconnect phase and any already synchronized at startup. All sequences were complete and ordered, without duplicates. All 90 missed frames replayed. Intentional offline time is excluded from live latency.

Times in ms include creation, commit, dispatch, proxy and client receipt. The upper column uses the upper clock offset bound for each run's slowest receipt. These are short tests over one network. Future network conditions can differ.

| Release | Seq window | Live n | Min | Median | p95 |  p99 |  Max | Upper | ≥1 s |
| ------- | ---------- | -----: | --: | -----: | --: | ---: | ---: | ----: | ---: |
| 54dc3ee | 493–512    |    870 | 124 |    137 | 201 |  897 | 1099 |  1223 |    5 |
| 09a4b6a | 598–616    |    870 | 124 |    207 | 288 |  319 |  601 |   727 |    0 |
| 09a4b6a | 621–639    |    820 | 125 |    218 | 715 | 2698 | 3033 |  3157 |   35 |
| a5ae796 | 740–758    |    823 | 127 |    162 | 211 |  247 |  265 |   387 |    0 |
| a5ae796 | 763–780    |    820 | 128 |    162 | 220 |  241 |  572 |   695 |    0 |
| a5ae796 | 814–832    |    820 | 128 |    165 | 269 |  270 |  493 |   616 |    0 |

- The fresh baseline captured five delays of at least one second. The original longer run below had 17.
- The first change serialized each event once and paced groups sharing an address. One run passed. Another had 32 late receipts on sequence 636 alone. The server counts include other connections and cannot identify a particular packet as the cause.
- The final change sends live balls ahead of scorecards with shorter per-address delays. Only public state snapshots use negotiated compression. Two runs were in the first innings, then a third used the larger second-innings scorecard after seq 809. Typical shared-address delivery included a small extra wait compared with the baseline. Observed maxima include this wait.
- The first two pacing-only runs coincided with 201 VM-wide TCP retransmissions and 49 TCP timeouts. The first two runs on the revised release coincided with 58 retransmissions and one TCP timeout. These aggregate counters also reflect changing traffic and network conditions.
- Local verification passed TypeScript, lint, formatting, build, 12 unit tests, 18 integration tests and 11 Chrome scenarios. A 50-socket local run measured 3/29/57/61/64 ms for min/median/p95/p99/max over 420 live receipts. Mixed compression support, consecutive commits, duplicate suppression and bounded delay are covered by the stream tests. The public smoke check at 790–793 passed after the release. Public Chrome checks passed across all six viewport widths including an offline reload and catch-up on the new release. The production host, SQLite ledger and API contract are unchanged.

## Initial release on 27 December 2026 IST

[Phoenix deployment](https://krikbuzz-live.129-153-124-89.sslip.io) · [GitHub runtime commit 54dc3ee](https://github.com/Vigneshwaran1127/krikbuzz-live/tree/54dc3eee6a0eb98fbd73d558357c3f3712215432). Ubuntu 24.04, Node 24.24.0, one SQLite database and Caddy. Remote checks originated on a separate Windows machine. Evidence here is a point-in-time observation.

| Scenario              | Observed production result                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTPS and discovery   | Home page and exact health JSON passed, demo listed, WSS live frames and REST replay matched at seq 56–59 and again at 147–150 after restart.                                                                                                                                                                                                                                                              |
| Continuous simulation | The full replay through 284 was contiguous across two match cycles. Median interval 2,500 ms, p95 2,501 ms. One interval exceeded three seconds, 3,240 ms at seq 98 around the controlled restart. The sample includes one manual admin ball. The simulator continued with zero connected fans.                                                                                                            |
| Accounts and roles    | Fan signup ignored requested admin role. Duplicate signup 409, wrong login 401, both roles logged in. Identity with and without a token returned 200 and 401. Anonymous and fan simulation returned 401 and 403. A fan could not read admin metrics. Admin simulation succeeded.                                                                                                                           |
| Prediction            | Invalid bucket 400, one valid pick 201, repeat 409. Cycle 1 innings 1 over 14 settled in the 6–10 bucket for 10 points. Prediction history and leaderboard reflected the result. The test fan is labeled Match QA.                                                                                                                                                                                         |
| Chat                  | Anonymous post 401. A server-side word filter rejected abuse with 422. A benign message passed real Gemini moderation, was stored, broadcast and recovered after restart. The separate hostile model example was tested with the real provider locally.                                                                                                                                                    |
| Ask and commentary    | Gemini-assisted answer at seq 78 matched Chennai Comets 124/2 after 12.4 overs. A request to invent a final score returned the exact refusal. Replay through 284 had 270 AI statuses and 14 factual fallbacks. AI counts include cached equivalent wording. Both completed innings stored exactly three highlights with AI selection.                                                                      |
| Streams               | Observed ball, match_state, commentary, leaderboard, chat and prediction frames. The summary was verified via snapshot. Separate history page returned the prior 50 balls.                                                                                                                                                                                                                                 |
| Public browser        | Fresh headless Chrome context. All available tabs at 320, 375, 390, 768, 1024 and 1440 px fit without document overflow. Simulated label, Privacy and Join checked. Offline reload showed stale data and advanced by at least two balls on reconnect. No page exceptions.                                                                                                                                  |
| Restart and backup    | Live SQLite quick_check passed at seq 95 with one chat and one pick. A controlled service restart preserved both logins, a prior delivery timestamp, the pick and chat. Seq advanced from the recorded 77 to 105. A separate off-host snapshot at seq 186 passed SHA-256 comparison, quick_check and matching ledger count, max and saved seq. Full VM power loss and disaster restore were not exercised. |
| Resource sample       | At seq 286 service uptime was 473 s since restart, RSS 107,421,696 bytes, DB 241,664 bytes, WAL 4,120,032 bytes, free 46,715,879,424 bytes. 20 of 400 rolling daily provider attempts in this database, zero pending jobs, no active cooldown.                                                                                                                                                             |

### Production WebSocket latency

Each external run opened 50 standard WSS sockets, disconnected 10 for at least three deliveries, then resumed using each cursor. No missing, duplicate or out-of-order deliveries. Each calibrated run replayed 30 missed frames. Timings below are in milliseconds from ball creation through client receipt. Replay age is excluded. The longer run includes 700 observations on 14 balls seen live by all 50 clients.

| Path and sequence                                     | Samples | Min | Median | p95 |  p99 |  Max |
| ----------------------------------------------------- | ------: | --: | -----: | --: | ---: | ---: |
| Windows to public WSS, 108–119                        |     470 | 124 |    133 | 191 |  591 | 1043 |
| Windows to public WSS, 135–145                        |     420 | 124 |    132 | 183 |  294 | 1190 |
| Extended public WSS, 165–182                          |     820 | 123 |    137 | 250 | 1114 | 1178 |
| Extended subset with all 50 receiving live            |     700 | 123 |    136 | 250 | 1003 | 1178 |
| VM clients via local Caddy TLS, 50 sockets × 10 balls |     500 |   3 |      6 |  11 |   12 |   12 |

**Initial release target partially met.** Estimated delays reached one second or more on 17 of 820 live observations in the extended run. Replay age had a median of 3,504 ms, reflecting the planned disconnect. The VM check included TLS through the same proxy and used one clock. It excludes the external route. These tests do not establish the cause of individual outliers or a global latency guarantee.

The first remote sequence check (64–73) passed, but clock skew made its raw median −18,366 ms unusable. [Calibration](tests/clock.ts) measures six authenticated round trips before and six after. For each sample, server time equals the timestamp of the matching ball plus admin-reported age. Subtracting local receive and send times gives lower and upper offset bounds. The midpoint of their intersection estimates the offset under a stable clock assumption. Corrections for the three runs were +18,501, +18,500 and +18,504 ms respectively. The extended interval was +18,378 to +18,630 ms, about ±126 ms uncertainty. Sub-second classifications are estimates. No system clock was changed.

### Reproduction on the owner's deployment

```sh
URL="https://krikbuzz-live.129-153-124-89.sslip.io"
npm run smoke -- "$URL"
npm run load -- "$URL" --clock --extended --detail
node --import tsx tests/public-ui.ts "$URL"
node --import tsx tests/production.ts "$URL" status
```

The public smoke test and ordinary load script require no sign-in. Use a load target only with permission. The optional calibration and production checks require the exact HTTPS origin in the owner's ignored .env.production. The status check uses the existing test fan. The explicit contracts mode creates a fan, admin delivery, immutable prediction and public message and consumes free AI requests. Use it only on an approved deployment. The after mode compares saved evidence after an authorized restart. Keep .tmp private. A test-script ordering error in a follow-up identity check was corrected and that check rerun successfully.

## Local checks

The initial release on 27 December passed **11 unit and 17 integration tests**, the build, **11 Playwright tests** and 50 local connections with 10 reconnects. The 420 live receipts had min/median/p95/p99/max of 5/8/9/9/9 ms. That suite includes public-root isolation, WebSocket origin and read-only handling, and SQLite backup integrity in addition to the earlier checks below. See [security scope](SECURITY.md).

Earlier local runs on 27 December 2026 IST. Windows, Node 26.13.1, npm 11.20, built Vite assets, Chrome through Playwright and disposable SQLite fixtures. Source at the application milestone 1e49bcb plus the browser gap test. These earlier measurements cover local fixtures only.

| Check                         | Command                                   | Expected                                                                                                            | Actual                                                                                                                                       | Result  |
| ----------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Static validation             | npm run check                             | strict TypeScript, lint and consistent formatting                                                                   | all checks clean on application milestone                                                                                                    | Pass    |
| Scoring and pure rules        | npm test                                  | integer overs, all outcomes, buckets, transitions, deterministic sample, rate limits, allowlist, pressure threshold | 11 unit checks including 3,000 seeded deliveries                                                                                             | Pass    |
| Integration                   | npm test                                  | contract, guards, roles, duplicate race, moderation, push routes, recovery, persistence, stream ordering            | 14 integration checks, including forced duplicate live event during a paged replay                                                           | Pass    |
| Compiled app                  | npm run build                             | server output and static assets                                                                                     | build succeeded. Client JS 251.90 kB, 80.51 kB compressed. Bundler warns about React client directives in Lucide, no observed client failure | Pass    |
| Browser layout                | npm run browser                           | no page overflow, all panels and accessible modal                                                                   | 6 widths passed at 320, 375, 390, 768, 1024 and 1440 px                                                                                      | Pass    |
| Browser fan flow              | npm run browser                           | register, score change, pick, standings, literal HTML, Ask, refresh, admin denial, bad then good login              | scenario passed using simulated provider                                                                                                     | Pass    |
| Browser offline and voice     | npm run browser                           | reconnect after multiple balls, cached reload and edited speech transcript                                          | 3 scenarios passed. Speech engine mocked                                                                                                     | Pass    |
| Gap recovery                  | npm run browser -- tests/gap.spec.ts      | drop one ball, duplicate the next, observe REST since and contiguous cursor                                         | browser scenario passed                                                                                                                      | Pass    |
| Real Gemini                   | npm run gemini                            | grammar-valid line, benign and hostile classifications, grounded answer and three highlights                        | 5 real calls passed. Additional initial commentary and updated answer schema checks passed independently                                     | Pass    |
| Local compiled smoke          | npm run smoke                             | page, exact health, demo, three live deliveries with intervals ≤3s and identical REST sequence                      | localhost:3000 advanced 1 to 4                                                                                                               | Pass    |
| Dependency review             | npm audit --audit-level=moderate          | inspect known advisories                                                                                            | npm reported 0 vulnerabilities at inspection                                                                                                 | Pass    |
| Credential check              | npm run secrets and git check-ignore .env | private files ignored, no known local secrets or recognized credential signatures in staged text or local history   | clean at both code pushes                                                                                                                    | Pass    |
| Real background notifications | compatible device and HTTPS               | permission, delivery, click and unsubscribe                                                                         | backend subscription, fake send and expiry tested. No real push provider or device test                                                      | Pending |

## Fan-out on loopback

Run `npm run load`. A disposable file-backed instance runs the 2.5-second simulator with no live provider. The script attaches 50 standard ws clients, measures three live deliveries, removes 10 clients for three deliveries and reconnects from each cursor. It checks another three live deliveries and compares each complete array to the exact integer range. Both runs covered seq 2–10 for 450 expected observations, with 420 live and 30 replayed. Each run had **zero missing, duplicate or out-of-order deliveries**.

| Observation, ms         |   n |  Min | Median |  p95 |  p99 |  Max |
| ----------------------- | --: | ---: | -----: | ---: | ---: | ---: |
| First live run          | 420 |    5 |      7 |    9 |   10 |   10 |
| Second live run         | 420 |    6 |      7 |    9 |    9 |    9 |
| Second replay event age |  30 |   13 |   2525 | 5026 | 5026 | 5026 |
| Second GET /api/matches |  15 | 0.54 |   0.89 | 21.6 | 21.6 | 21.6 |

Latency is client receipt time minus the server's creation timestamp, including commit and dispatch. The timestamp is recorded before the SQLite commit. Both endpoints shared the host clock. Replay age includes intentional disconnection. This is neither a server-only timing nor a WAN estimate. The second run sampled 110.6 MiB peak combined RSS and 1.6% of one core for the clients and service combined. First run was 106 MiB and 1.8%. The short test does not measure saturation, memory drift or sustained uptime. No 100,000-client test was performed.

## Limitations and fixes

A local module import mismatch with web-push 4 was corrected to named exports. Manifest placement and an incorrectly placed SQL index were corrected before the final build. A Vite environment issue had included development React. Isolating the build reduced JS from roughly 476 to 252 kB. Browser tests used isolated fake provider responses, separate from the real Gemini requests. Pressure threshold coverage is a unit test, not sustained network saturation. Recovery recreates a service on the same file, not a host power failure. Offline reload was exercised in Chromium. Installation on a physical phone, microphone permission, network partition soak, cross-browser push and long-term availability remain unverified. A dependency or signature scan is not a security guarantee.
