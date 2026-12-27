# Architecture

One Node process owns one SQLite file. The public origin serves the built client, REST and the standard WebSocket protocol. This design is intentionally limited to one writer and one host. It removes a database credential and lets scoring, delivery history and prediction settlement share a local ACID transaction. MongoDB Atlas would be a reasonable alternative for independent replicas, but it would need a remote transactional deployment and simulator coordination.

```mermaid
flowchart LR
  F[React match centre] -->|HTTPS| X[TLS reverse proxy]
  F <-->|WSS| X
  X --> N[Express and ws]
  S[1.8 s default deadline] --> N
  N -->|BEGIN IMMEDIATE| D[(Persistent SQLite)]
  D -->|pending jobs| A[Bounded AI worker]
  A <-->|outcome and candidate words| L[Local neural worker]
  A <-->|moderation, Ask and recaps| G[Gemini Flash-Lite]
  N <-->|moderation and read-only facts| A
  A -->|patch existing seq| D
  A -->|commentary and highlights| N
  N -->|on wicket| P[Optional Web Push]
  P --> W[Service worker]
  W --> F
```

## Production path

A browser opens the [simulated match](https://krikbuzz-live.129-153-124-89.sslip.io) over TLS. Caddy terminates HTTPS and WSS, then forwards both to a single loopback listener on the Phoenix VM. One proxy hop is trusted. The Ubuntu systemd unit reads secrets outside the release, runs as an unprivileged user and restarts after an unexpected exit. Swapping code under /opt leaves the database under /var/lib intact.

[Operations](server/ops.ts) records process memory and CPU, sequence age, sockets, pending commentary, quota and storage every 15 minutes. A daily online snapshot is written to a private staging file, then atomically replaces the previous copy. This protects against a damaged active ledger. The [operator backup](ops/backup.ps1) independently checks an off-host copy. Recovery is manual and limited to the most recent surviving snapshot. See [the runbook](DEPLOYMENT.md) and [security controls](SECURITY.md).

## Code boundaries

- [shared/game.ts](shared/game.ts) defines teams, outcome probabilities, integer scoring, types, rates and prediction rules. The function deliver returns a new match plus a ball without modifying the old match.
- [server/main.ts](server/main.ts) and [config.ts](server/config.ts) validate the runtime, open the service, start the timer and handle termination. [app.ts](server/app.ts) owns Express routes, auth, limits, the event order and health. [store.ts](server/store.ts) owns schema and transactional changes.
- [stream.ts](server/stream.ts) handles the upgrade, heartbeat, match room, ordered replay and pressure limits. [ai.ts](server/ai.ts) isolates provider JSON and jobs. [facts.ts](server/facts.ts) contains the statistical allowlist. [push.ts](server/push.ts) handles optional notifications.
- [client/main.tsx](client/main.tsx) owns navigation, session UI and dialogs. [live.ts](client/live.ts) coordinates REST, local public snapshots and socket state. [score.tsx](client/score.tsx) renders the board, tables and paged history. [fans.tsx](client/fans.tsx) owns predictions, rank, chat and Ask. [extras.tsx](client/extras.tsx) handles opt-in device APIs. CSS is local. No query cache or router is needed for a single match screen. [public/sw.js](public/sw.js) caches a static allowlist and handles push.

## Storage and invariants

```mermaid
erDiagram
  USERS ||--o{ PREDICTIONS : makes
  USERS ||--o{ CHAT : posts
  USERS ||--o{ SUBSCRIPTIONS : owns
  MATCHES ||--o{ BALLS : records
  MATCHES ||--o{ PREDICTIONS : settles
  MATCHES ||--o{ CHAT : hosts
  MATCHES ||--o{ SUMMARIES : produces
  MATCHES { text id PK
            text state }
  BALLS { text matchId PK
          int seq PK
          text body
          int pending }
  USERS { int id PK
          text email UK }
  PREDICTIONS { int userId PK
                text matchId PK
                int cycleId PK
                int innings PK
                int over PK }
```

Relationships above include logical links. Only users are referenced via enforced foreign keys. Summaries are scoped to the one demo match. Supporting a second match requires matching changes to queries, summaries and clients.

| Table         | Data and lookup                                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users         | integer id, display name, normalized unique email, hash, role constrained to fan/admin, creation time                                                                      |
| matches       | id, created and serialized current state including cycle, teams via card indexes, limit, seq, innings, result and updated timestamp. Exclusive file lock denotes ownership |
| balls         | composite key (matchId, seq), cycleId, innings, over, JSON delivery with totals and commentary, pending flag. byOver, partial ends and jobs indexes                        |
| predictions   | composite key (userId, matchId, cycleId, innings, over), bucket, actual, nullable points and creation time. settlement and standings indexes                               |
| chat          | incrementing id, matchId, userId, approved text, timestamp, moderation marker. history index by match and id                                                               |
| summaries     | key (cycleId, innings), frozen statistics, nullable body and creation time. summaryJobs finds unprocessed innings                                                          |
| phrases       | legacy cache retained for rollback, unused for new lines                                                                                                                   |
| calls         | provider attempt timestamps for rolling quota control, pruned on new requests                                                                                              |
| subscriptions | endpoint primary key, user id, serialized Web Push subscription                                                                                                            |

The schema loads on first boot. WAL with FULL synchronization and exclusive locking is for local durable filesystems. Boot fails if the database is already owned. No deletion of historical deliveries or reset of seq occurs. The SQLite engine handles WAL recovery on reopen. Reading large histories uses bounded pages. The current ledger is unpartitioned.

## Identity and safety

Signup validates the body and inserts only email, hash and name. A database default chooses fan. An admin can only be provisioned using the configured email and password at startup. A colliding fan stops startup. Login compares bcrypt hashes asynchronously, including a dummy hash for absent accounts. The signed subject is the user id. On each protected request the guard verifies HS256, issuer and expiration and reloads the role. Logout clears the browser session. Already issued tokens remain valid up to 12 hours. Limits are in-process per IP or user. Only trust a proxy count matching the deployment. Helmet sets browser protections, routes apply an origin check, queries bind data and React renders text. See [limitations](DEPLOYMENT.md) for operational risks.

## Cricket clock and settlement

The timer advances even in an empty room. At startup a new or overdue match advances immediately. Otherwise the service waits for the remaining period measured from the last saved timestamp. Monotonic deadlines prevent accumulating tick duration as drift. A failed tick retries after at most 200 ms. There is no synthetic backfill during downtime. Startup reserves the admin address synchronously, hashes asynchronously and gates login on completion. Each tick reads persisted state under BEGIN IMMEDIATE, computes a new card, inserts the ball, replaces the match, settles eligible predictions and creates any summary job. Only COMMIT allows publication. A failure before commit rolls everything back. Scoring is synchronous, so a later timer cannot overlap the transaction. Background jobs perform network work outside it.

The fictional teams alternate who bats first. Each innings ends on 10 wickets, the legal limit or a successful chase. A tie is final. The next tick advances the cycle. Allowed outcomes are dot, 1, 2, 3, 4, 6, bowled, one wide or one no-ball. Wides and no-balls cost one extra and leave the legal count unchanged. A no-ball counts as faced here. Odd batter runs change ends and a completed over changes them again. Five bowlers rotate. No byes, mixed extras, run-outs, field placement, free hits, reviews, rain adjustments or super overs are simulated.

For instance, 145 runs from 100 legal balls display 16.4 overs and a rate of 145 × 6 ÷ 100 = 8.70. Overs are formatted only at presentation. A zero denominator returns 0.

Prediction submission takes the same write lock as a tick. It reads the latest card inside the transaction. Any delivery sets started to that one-based over number, including a wide at 0.1. The request winning the lock first commits before that delivery. A later request sees the updated marker. The composite key rejects a second pick, including simultaneous submissions. Over totals include extras. At over end, including a terminal partial over, only rows with NULL points are scored. Picks for later overs that never start are voided. The ranking sums settled scores across cycles and breaks ties by exact picks then user id. There is no second counter to double increment.

## Reconnect proof

```mermaid
sequenceDiagram
 participant C as Fan
 participant W as Room
 participant D as SQLite
 C->>W: since=100
 W->>W: Register with empty live buffer
 W->>D: Capture committed high H=104
 W->>D: Page 100 < seq <= 104
 D-->>W: 101 through 104
 Note over W: 105 commits while replay yields and is buffered
 W-->>C: 101,102,103,104
 W-->>C: drain 105 once
 W->>W: Clear buffer synchronously
 W-->>C: match_state synced
 W-->>C: 106 live
```

Only ball advances the cursor. Each peer rejects a jump and ignores seq at or below last. Registration precedes the high-water read. Pages of 128 yield between sends. A live tick occurring during those yields joins the ordered buffer along with its state and any auxiliary frames. Drain and transition do not await anything, so no intervening tick can fall into a gap. An event after that turn uses direct mode. A crash after commit but before send is handled by requesting the missing rows on reconnect.

The client opens with a public snapshot, or its matching persisted snapshot and cursor, then subscribes from that position. A promise chain serializes incoming frames. Duplicates are discarded. On a gap the REST replay is applied first. Only after appending a contiguous ball does the client persist its cursor. A synced frame updates the full card and refreshes recent chat, summaries, commentary and standings. The live tail is bounded to 100 deliveries, with separate 50-row history pages. Cached data is marked stale while offline. Retry uses exponential delay capped at 15 seconds plus jitter. A retained cursor survives repeated retries. On reload the saved card wins over a cursor saved between two frames. A restored database behind that card requires operator investigation.

The server pings every 20 seconds. Missing pong, a backlog above 1 MiB or a replay buffer that would exceed 512 frames or 1 MiB terminates the peer. Replay pauses above 256 KiB, with a roughly 30-second stall cutoff. Room cap is 2,000 configured, not a benchmark. Reconnect and replay restore durable deliveries. Auxiliary updates are replaceable using current snapshots.

### Live delivery on shared networks

The server serializes each shared event once. A live ball goes out as plain JSON and keeps its original creation timestamp. A client that negotiates permessage-deflate can receive compressed public match state frames of at least 1 KiB. Each message has its own compression context. Concurrency is capped at four compression jobs. Other clients receive the same JSON uncompressed. The browser's WebSocket implementation handles decompression.

Multiple viewers behind a single public address share bandwidth. Up to three sockets per address receive immediate writes. For larger groups, the server staggers live ball writes over a maximum scheduled 95 ms per address. For 50 clients, the final slot is 49 ms. An address with one viewer remains independent of those groups. The server gives each small live frame a 45 ms head start over subsequent frames in the same burst. A FIFO queue preserves order, counts toward the existing 1 MiB pressure limit and cannot extend the timer on new deliveries. A disconnect clears its timer and queued frames. Replay retains the original high-water mark and buffer algorithm.

This trades a small delay on shared networks for fewer simultaneous transmissions. Timer deadlines are scheduling targets. Neither local timers nor a successful finite benchmark can guarantee internet latency. See [the measured results](TEST_REPORT.md).

## Grounding and availability

1. **Commentary.** After publishing the committed delivery with pending score text, the oldest 16 pending rows can be sent as one ordered batch. [LocalModel](server/commentary.ts) starts a worker with an empty environment and a five-second timeout per attempt. [The model](server/language.ts) fits a 24-unit tanh neural network to 36 project-authored example sentences once per worker. Training uses next-word cross-entropy over 140 shuffled epochs. For each ball, the outcome and two previous tokens predict a softmax distribution. The decoder samples 24 candidate sentences independently, up to 11 tokens each. No sentence lookup or external weights are involved. A separate outcome grammar rejects unsupported words, counts and roles. Only after validation does the service copy the actual player names. The first valid candidate wins. Only unresolved outcomes get one more attempt. A timeout retires the worker before retry. Two timeouts can stall the ordered commentary queue for about ten seconds plus scheduling, while scoring continues. If both attempts fail, the factual text becomes an explicit non-AI fallback. One conditional update per pending row commits before ordered same-sequence patches. Interrupted pending jobs resume on restart. Old final rows stay unchanged. The language is deliberately narrow and repetition is possible. Summary calls have their own queue so provider latency cannot hold up commentary.
2. **Chat.** Authenticate, validate, enforce a sliding five per ten seconds, reject obvious abuse locally, then require a valid allowed decision from Gemini. Rejection returns 422. An outage returns 503. Only approved rows are stored and sent.
3. **Ask.** Full-match expressions identify supported questions. Other text gets a fixed refusal without a call. Approved functions read current cards and the latest completed over in this cycle. Gemini selects direct or contextual presentation and optionally one approved supporting fact. All text carrying numbers comes from backend calculations. No generated query, unvalidated output or arbitrary instruction is run. Invalid responses fall back to the direct fact.
4. **Innings.** End-of-innings statistics are frozen in the same transaction. The model ranks three distinct highlights from five computed facts including the score. Invalid selection uses three marked statistical highlights. Both are persisted.
5. **Quota.** Four simultaneous provider calls maximum, bounded timeouts, exponential retries for transient failures and cooldown for rate limits. Attempts count before dispatch. Non-moderation calls use at most roughly 72% of configured windows, preserving headroom for chat.

## Scale boundary

At 100,000 fans, this process would reject connections at its configured cap first. Raising it alone would expose descriptor, TLS, queue memory, serialization, bandwidth and replay pressure. Large score frames and per-peer transmission are costly. A future design would send compact deltas, partition gateway rooms behind a load balancer, coordinate a fenced simulator owner, publish through Redis, store replay in a shared indexed log, share rate limits and cache immutable results. Redis Pub/Sub alone cannot replay missed events. Monitor seq age, send backlog, event-loop delay, DB commit latency, provider failures, egress and replay lag. Two-instance G1 is unimplemented. Both local and public tests used 50 clients. See [timings](TEST_REPORT.md).
