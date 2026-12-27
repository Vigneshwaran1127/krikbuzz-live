# Learning and presenting Krikbuzz Live

Start with a single ball. A timer chooses its outcome. The cricket rules calculate a new score. SQLite saves the ball, current score and prediction outcomes in one transaction. The server emits a WebSocket frame. The browser renders it. Commentary arrives separately. Every technical section of the presentation can be explained by following this path.

## Two-minute public demonstration

1. Open [the live deployment](https://krikbuzz-live.129-153-124-89.sslip.io) in a fresh browser. Point to the simulated match label, sequence and changing scoreboard. Explain that the timer runs without a viewer. The old release used 2.5 s and the local candidate defaults to 1.8 s.
2. Pick a future over as a fan. Try locking it twice in the local test. Watch the standings update after settlement. Keep credentials off screen. Open Ask and compare the answer's sequence with that delivery.
3. Disconnect temporarily. Explain the stale indicator, last applied cursor, high-water mark and catch-up barrier. Compare the [production load runs](TEST_REPORT.md) with the VM-local measurements. A replay's age includes offline time.
4. Show [the service unit](ops/krikbuzz.service) and [backup code](server/ops.ts). The VM runs a single writer. A new release changes the code directory while the same protected SQLite file retains the current match, picks and AI budget. The restart test crossed a 3.24 s interval and kept all prior delivery IDs.

## Run the exercise

Use Node 24.14+ and npm. From the project root run `npm ci`, `npm run build` and `npm start`. Visit [localhost:3000](http://localhost:3000). If an instance is already running, use that one. The service deliberately prevents a second owner of the same database. See [the environment table](DEPLOYMENT.md) for a private secret, Gemini key and optional admin seed. With no provider key, Ask still calculates facts, local commentary continues and chat is unavailable.

Open a second terminal in the project and run `npm run smoke`. It compares live seq values with the HTTP replay. Then run `npm test`, `npm run browser` and `npm run load`. The latter two start disposable fixtures. Do not load-test an unrelated server. Run `npm run gemini` only against a confirmed free project with quota available. It makes real requests. Do not show environment files, browser storage tokens or request authorization headers on screen.

## Reading map

| File                                                              | What to trace                                                                    |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| package.json, package-lock.json                                   | Scripts, Node requirement and pinned dependency graph                            |
| tsconfig.json, tsconfig.server.json, eslint.config.js             | Shared strict checks and separate server compilation                             |
| vite.config.ts, index.html                                        | Build environment isolation, root element, manifest, client entry                |
| shared/game.ts                                                    | Match and ball types, scoring, strike, chase, prediction functions               |
| server/config.ts, server/main.ts                                  | Environment parsing, service creation, port binding and shutdown                 |
| server/store.ts                                                   | Database schema, prepared statements, transactions, tick and predict             |
| server/app.ts                                                     | createApp, Express guards, Limiter, HTTP contract, simulator loop and broadcasts |
| server/stream.ts                                                  | Upgrade validation, room membership, high-water replay, heartbeat and pressure   |
| server/facts.ts                                                   | Normalization, question patterns, best, highlights and facts                     |
| server/ai.ts                                                      | Provider adapter, request limits, moderate, ask, annotate, summarize and pump    |
| server/push.ts                                                    | Endpoint allowlist, VAPID and wicket delivery                                    |
| client/main.tsx                                                   | App, Dialog, Access, Admin, active panel, token and prediction refresh           |
| client/live.ts                                                    | HTTP helper, persisted snapshot, useLive, retry, handle and apply                |
| client/score.tsx                                                  | Team crests, scoreboard, Players tables, full Scorecard and Feed history         |
| client/fans.tsx                                                   | Predict, Ranks and Lounge state and actions                                      |
| client/extras.tsx                                                 | User-initiated microphone and notification flows                                 |
| client/style.css, public/                                         | Adaptive layout, fonts, icons, backdrop, manifest and service worker             |
| tests/game.test.ts, tests/api.test.ts                             | Seeded cricket invariants and HTTP contracts with Supertest                      |
| tests/stream.test.ts, tests/recovery.test.ts, tests/push.test.ts  | Replay race, restart, provider delay and push behavior                           |
| tests/fixture.ts, playwright.config.ts, tests/*.spec.ts           | Isolated local fixture, browser journeys, offline and gap injection              |
| tests/load.ts, tests/smoke.ts, tests/gemini.ts, tests/secrets.mjs | Fan-out, target verification, explicit real-provider check and credential scan   |
| Dockerfile, .dockerignore, compose.yaml                           | Build allowlist, non-root service, local proxy port and persistent volume        |

Read the [architecture diagrams](ARCHITECTURE.md) alongside the code. The HTTP examples and data shapes are in [API.md](API.md).

## From startup to a result

### 1. Configuration and identity

`config(env)` accepts environment strings, coerces bounded integers, validates the model and checks dependent settings. Invalid configuration stops startup. `createApp(c, provider?)` constructs a Store, HTTP server, socket rooms, limits, AI and optional push service. A test can inject a fake provider. Gemini handles moderation, Ask and summaries when configured. Commentary uses a local worker. On listen, the timer advances immediately for a new or overdue match, otherwise it resumes the persisted deadline.

Think of a Zod object as a runtime version of a Java DTO validator. TypeScript alone cannot validate JSON from strangers. Signup trims and normalizes the email, validates name and password, hashes with bcrypt and inserts an account. A database uniqueness constraint is the final arbiter for concurrent signup. There is no user-supplied role in the insert. Login compares a supplied password with the stored salt and hash. A successful response carries a signed 12-hour JWT and public account fields. Passwords never appear in that result.

`guard` extracts a Bearer token, verifies its algorithm, signature, issuer and expiry, then finds the subject in SQLite. The role on this row authorizes an admin action. An administrator is provisioned from private startup settings. An existing fan cannot be promoted by merely matching the configured email. The UI hides controls, but the server enforces access. Sign out clears the client session. A stolen token would still work until expiry. Discuss revocation and browser script exposure if asked.

### 2. Data structures and storage

A Match has a public id, cycleId, seq, over limit, one or two cards, update time and result. A Card stores integer legal deliveries, players, strike indexes, runs, extras, wickets, current partnership, started over and over subtotal. A Ball freezes the event and post-delivery totals. It also remembers the pre-delivery batter and bowler. One event can end an innings, so the ball and the latest active card can legitimately refer to different innings.

SQLite tables resemble MongoDB collections, but composite primary keys and SQL transactions do the consistency work. users has unique email. matches has one current JSON state. balls is the append history with a mutable commentary field. predictions stores one pick per user, match, cycle, innings and over. chat references users and stores only accepted messages. summaries freezes innings facts. phrases is retained for older releases. calls records quota attempts. subscriptions holds opt-in push endpoints. Read the CREATE statements next to Store's constructor. The file lock prevents a competing owner. Indexed sequence range queries avoid reading unrelated history.

### 3. Cricket logic

`draw(random)` maps a random number to an outcome. A supplied generator yields reproducible test inputs. `deliver(previous, outcome, now)` returns a new match and delivery. First it creates a new cycle if the last result is final, preserving seq. Otherwise it clones the prior state. It determines the striker, partner and bowler before adding runs. A changed over resets the subtotal. Any delivery marks that over started.

A wide adds one extra and advances neither the legal counter nor balls faced. A no-ball adds one extra and a ball faced under this simulator's convention, without advancing legal balls. Legal outcomes increment batter and bowler counters. Odd runs swap ends. A bowled wicket records the dismissal and replaces the batter if possible. Six legal balls swap ends. The chase ends on reaching the target even from a wide. A tie remains a tie.

For 100 legal balls, divide by six and keep the remainder. The notation 16.4 means sixteen overs plus four balls. The current rate at 145 runs is 145 × 6 ÷ 100 = 8.70. For a target of 166 and a chase of 145 from 100 balls in a 20-over match, 21 runs are needed off 20 balls. Required rate is 21 × 6 ÷ 20 = 6.30. A zero divisor returns 0. Batter strike rate uses a factor of 100. Bowler economy uses 6.

### 4. One commit, then broadcast

`Store.tick(outcome)` opens BEGIN IMMEDIATE. It reads the latest state, calculates the next delivery, stores the ball with pending status, writes the new match and settles an ending over. For an innings boundary it also creates a summary job and voids unstarted picks. If any statement fails the transaction rolls back. There is no network await inside this section. The app's tick receives the committed result, publishes ball and match_state, then emits scoring events if necessary. It starts AI work and optional notifications separately.

A crash during the transaction leaves the old state. A crash after commit and before broadcast leaves a durable ball for replay. A crash during AI work leaves a pending row. These are different failure points and should be explained separately.

### 5. Predicting against a moving clock

`upcoming(m)` proposes the first unstarted over. An over is one-based. At 4.0 overs the next delivery is 4.1 of over 5. If it is wide, the display still says 4.0, but started is already 5. A calculation based only on legal balls would accept a late prediction.

```mermaid
flowchart TD
  P[Pick request] --> L[SQLite write lock]
  B[Delivery tick] --> L
  L --> V{Which ran first?}
  V -->|Pick| C[Validate cycle and over, insert once]
  V -->|Delivery| S[Update started even on wide]
  S --> R[Later pick rejected with 409]
  C --> E[Over ends, settle only NULL points]
```

For the sequence wide, 4, 1, 0, 6, 0, 1 the over scores 13 from six legal balls. bucket returns 11+. The distance between bucket indexes maps 0, 1, 2 to 10, 3, 0 points. A chase ending early settles the final partial over using actual runs. The leaderboard sums rows with points and uses exact hits to break ties. Because settlement updates the pick once, a later startup cannot add the score again.

### 6. Competition question one — How does a reconnecting fan recover every delivery?

Say this in your own words. The identifier is a match-wide integer that survives restarts and new cycles. A fan at 100 opens a socket with since=100. The server puts that peer in the demo room in replay mode before reading a committed high-water value, say 104. It sends 101–104 from ordered SQLite pages. A concurrent 105 is placed in the peer's buffer. The drain skips any seq already sent. Drain and the switch to direct mode share a synchronous event-loop turn. There is no query-to-subscribe gap.

`useLive` keeps a locally applied cursor and a cached public card. It chains asynchronous frame handlers so a REST repair finishes first. When 108 follows 106 it asks for balls since 106, applies 107 and 108 and ignores the duplicate 108. It persists the cursor after applying the ball. If saved snapshot and cursor disagree on reload it replays from the saved card. The service tracks pongs and drops slow or broken peers. Retries use exponential delay and jitter. Transport can duplicate an event. Idempotent application and replay deliver the contiguous effect.

Demonstrate with tests/stream.test.ts injecting a live duplicate during paged replay and tests/gap.spec.ts intercepting a real browser socket. Explain why the standard WebSocket protocol itself has no durable catch-up.

### 7. Competition question two — How do you prevent invented statistics?

Start with facts(question, match, last). It normalizes text and matches only supported complete expressions. Each match selects a small read-only calculation. For top scorer it filters eligible batters, finds the maximum stored runs and includes ties. For the last over it uses a completed delivery snapshot from this cycle. A request to fabricate facts or ignore instructions fails the allowlist and never reaches Gemini.

The provider sees a supported question, the computed answer, known context and approved supporting facts. It chooses direct or contextual rendering and an optional fact index. Zod rejects invalid output. The service renders stored data, so a generated score cannot be injected. A failed model call still yields the verified answer and an ai=false flag. The response also carries the sequence at calculation time.

`language.ts` trains a small neural model and samples words conditioned on the ball outcome. `annotate` independently checks the exact run, wicket or extra grammar, then inserts the names for BAT and BOWL. A score template is shown pending generation or as a labeled fallback. `summarize` checks that three distinct references include the score. The UI shows a deterministic recap if the selection is invalid. None of these flows lets a model execute SQL.

### 8. Moderation, pressure and optional devices

`Limiter.allow(key, max, window, now)` removes timestamps outside the rolling window and rejects when the remaining count already reaches max. For attempts at 0, 1, 2, 3 and 4 ms, a sixth at 9999 ms fails. At 10000 ms the first timestamp expires. Chat consumes a slot before moderation. A local rejection or negative AI result is 422. An unavailable classifier is 503. Only allowed text is inserted, broadcast and rendered as plain React text. Browser deduplication uses the message id.

The worker queries pending jobs in small batches. Provider attempts are counted in SQLite before dispatch. Timeout, retry delay, cooldown and caps protect the subscription budget. Priority moderation still can run out of quota. The observed free allowance cannot fund a unique generation per delivery. Local generation uses no remote quota. Show the limited training vocabulary and the separate grammar check.

The service worker caches the public shell. The client saves the public scoreboard with chat and standings removed, and shows stale status until synchronized. Speech starts from a button, produces editable text and uses the existing Ask endpoint. Profile controls a Web Push subscription. Only a wicket calls the notification path. A 404 or 410 causes deletion of the expired endpoint. Voice and real device delivery need independent testing.

### 9. Competition question three — What breaks first at 100,000 fans?

The configured room ceiling of 2,000 would reject connections first. The measured result is only 50 local clients. Beyond the cap consider file descriptors, per-socket buffers, TLS CPU, repeated JSON serialization and network egress. For illustration, a 4 KB update every 2.5 seconds for 100,000 fans would require about 160 MB/s before protocol overhead. That is an estimate, not an observation. A reconnect storm can dominate DB reads. Provider demand follows questions and chat and innings recaps.

Future work would put gateways behind a WebSocket-aware load balancer and share a durable indexed ledger. One fenced owner would generate each match. Gateways could subscribe to Redis Pub/Sub while using the ledger for missed rows. Cache score snapshots, pre-encode shared messages, limit backlogs, distribute rate limits and monitor event-loop lag, commit time, send queues, reconnection spikes and cost. Do not run multiple copies against a shared SQLite volume. Redis alone does not fix durable replay.

## Twenty-minute mock walkthrough

| Time        | Show                                | Explain or demonstrate                                                                                                  |
| ----------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 00:00–01:30 | Homepage                            | Introduce the fictional teams and simulated label. Show changing score, over notation and connection state.             |
| 01:30–03:00 | Scorecard and Commentary            | Read a batter's strike rate and bowler economy. Show current versus historical deliveries and AI status.                |
| 03:00–04:30 | Join free and Profile               | Describe validation, JWT subject, server role lookup and the fan 403 test. Do not reveal credentials.                   |
| 04:30–06:30 | shared/game.ts                      | Trace an odd run, wide, wicket, completed over and successful chase. Calculate 145 off 100.                             |
| 06:30–08:00 | server/store.ts                     | Walk from BEGIN IMMEDIATE to COMMIT and discuss crash boundaries.                                                       |
| 08:00–10:30 | server/stream.ts and client/live.ts | Draw the 100–105 example. Show the gap test and the high-water buffer.                                                  |
| 10:30–12:00 | Predict and Leaderboard             | Lock a future bucket, show the unique key, wide lock, 13-run example and rank.                                          |
| 12:00–13:30 | Fan chat                            | Show classification, sliding window, safe rendering and failure behavior. Use a test for rejection.                     |
| 13:30–16:00 | Ask and AI worker                   | Ask for top scorer, then request a future outcome. Explain allowlist, safe fact selection, phrase validation and quota. |
| 16:00–17:30 | Offline and recovery                | Show stale score and reconnect, describe device-dependent optional features.                                            |
| 17:30–19:00 | TEST_REPORT.md                      | State the client count, loopback latency, test limitations and first scaling boundary.                                  |
| 19:00–20:00 | DEPLOYMENT.md                       | Explain persistent disk, single owner, TLS proxy, health, deployment status and the next improvement.                   |

## Interview practice

1. **Why a simulator?** It supports continuous play independent of third-party sports data and makes deterministic tests possible.
2. **Are these actual teams?** No. The names, players and outcomes are fictional and marked simulated.
3. **Why TypeScript plus Zod?** Static types help the compiler. Runtime validation checks external JSON and settings.
4. **Why Express and ws together?** They share an HTTP listener, TLS origin and port. The upgrade handler serves the standard protocol.
5. **Why SQLite here?** One durable file provides transactions and simple local startup for a single owner.
6. **What prevents two simulators?** An exclusive SQLite lock prevents another process using the same ledger and start guards its interval.
7. **How do you survive a process restart?** The current match and ordered history are persisted together and pending jobs are queried again.
8. **Why preserve seq across matches?** The client can request one monotonic range even if a cycle ended during the outage.
9. **Why a cycleId too?** Over 5 of one match must be distinct from over 5 of another.
10. **Why store legal balls?** Decimal arithmetic on a string like 16.4 gives the wrong rate.
11. **Does a wide change the strike?** No. In this subset it adds a single extra and leaves the same striker.
12. **What about an odd run on the sixth ball?** Two swaps occur, so the same batter faces the next over.
13. **How is all-out detected?** Ten dismissals end that innings and no twelfth batter is selected.
14. **How is the target calculated?** One more than the first innings total.
15. **What if the scores are level at the end?** The result is a tie with no super over.
16. **Why bcrypt?** Its salt and work factor make identical passwords produce different stored hashes and make guessing more expensive.
17. **Why limit password bytes?** bcrypt considers at most 72 input bytes. Rejecting larger values avoids silently equivalent inputs.
18. **What distinguishes 401 and 403?** The former covers missing or unusable identity. The latter covers insufficient privileges or a disallowed origin.
19. **Can a fan submit an admin role?** The insert excludes that field. The database supplies fan and the guard reads the persisted role.
20. **How is duplicate email prevented?** Normalization followed by a unique index and conflict handling.
21. **Why not store the score only in memory?** Restarts would reset the cursor and make replay impossible.
22. **How do public spectators connect?** Fetch the demo snapshot and connect to the match socket from that seq. No token is required.
23. **Why register before reading history?** Events during the read would otherwise slip through a subscription gap.
24. **What is a high-water mark?** The fixed last committed sequence at the start of a peer's replay.
25. **Why paginate replay?** It bounds server memory and yields execution to live work while still returning the complete range.
26. **What happens to duplicate frames?** The client and peer cursor ignore older or equal sequences.
27. **Does commentary increment seq?** No. A patch references the original delivery.
28. **What detects dead peers?** A ping every 20 seconds and a missing pong on the following sweep.
29. **How is a slow recipient handled?** The server pauses replay at a soft threshold and terminates excessive queues. The client can resume later.
30. **Why jitter on retries?** It reduces simultaneous reconnection attempts after a shared outage.
31. **What wins the prediction race?** The first transaction to acquire the write lock. The later one must see its committed state.
32. **Why a unique prediction key?** Two concurrent clicks cannot produce two scored rows for one user and over.
33. **How are terminal partial overs handled?** Settle using actual runs. Remove later unstarted picks.
34. **How is a double award avoided?** Settlement updates only NULL points and rank is a sum over those rows.
35. **Why does the sixth message fail?** Five recent timestamps already occupy the sliding user window.
36. **What happens when Gemini is offline?** Chat fails closed. Ask returns verified facts and recaps use deterministic highlights. Commentary has its own local worker and switches to labeled score text if both local attempts fail.
37. **How do you handle prompt injection?** Restrict accepted questions, avoid executable model output, validate every response and render approved facts.
38. **How do you prevent fabricated shot direction?** The commentary grammar permits only supplied event details and approved verbs.
39. **How are calls bounded?** A concurrency cap, a bounded batch, rolling counters, timeouts, cooldown and retries limit provider traffic.
40. **Why reserve quota for chat?** A supported question can be answered from stored data. Chat must pass the AI gate.
41. **What does your p95 mean?** At least 95% of live observations arrived within that delay. On the current release the three public p95 values were 211, 220 and 269 ms. The largest single estimate was 572 ms, with a conservative clock bound of 695 ms. We decongested shared addresses by spacing ball writes and sending compressed scorecards separately. Typical delay increased slightly and the measured worst case fell.
42. **Why exclude replay age from live latency?** Replayed balls were generated while the fan was intentionally offline.
43. **What did the browser test actually verify?** It drove Chrome through responsive panels, account and fan actions, errors, gap repair, offline reload and mocked speech.
44. **Is speech recognition required?** No. A user can edit or type the question and send it through the same HTTP route.
45. **Why not cache the authenticated API?** A shared browser could expose private responses. The worker uses a static asset allowlist.
46. **Why is a public repository insufficient?** The evaluator needs a running HTTPS process with WSS, storage and continuous delivery.
47. **What does Redis solve?** It can distribute events and shared limits across future gateways, while durable replay still needs storage.
48. **What remains to prove?** Long-term availability, sub-second delivery under other network conditions, actual device push and microphone behavior, and my own code review.

Rehearse with the source open. Point to the actual function and test before making each claim. Never imply that a proposed deployment or scale design has already been verified.
