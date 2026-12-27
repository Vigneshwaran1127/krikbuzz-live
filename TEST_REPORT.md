# Verification record

## Submission candidate · 27 December 2026 IST

[Final local measurements](docs/monotonic-timing.json) · [Read-only VM check and release plan](DEPLOYMENT.md). Windows x64 10.0.26300, Ryzen 7 6800H, Node 26.13.1, npm 11.20.0, loopback, disposable SQLite. No external AI traffic. Formatting, type check, lint, **44 Node tests**, standalone build (Lucide directive warnings), and **12 Chrome cases** passed. Playwright exited successfully in 16.5 s of test time. No Node processes remained at the local check.

### Timing and replay

Reproduce with `npm run build`, `npm run load`, and `npm run load -- --restarts --extended --detail --dev-cadence`. The latter reads only the development TICK_MS and checks 1800 ms against each compiled service. Private test markers use process.hrtime.bigint() immediately before the scoring transaction, keyed by seq, through the client message handler. No public frame or ledger changes. Raw wall diagnostics remain visible, including negative counts (zero this run). The earlier failed wall-clock run below remains invalid.

Each of five compiled processes passed eight IPC probes near startup and eight after measured receipts. Each child reading had to fall inside the parent send/receive interval. The widest intersected offset interval was 0.1785 ms (limit 1 ms). This supports same-host comparison at the sampled times. Sub-resolution skew or unsampled drift remains possible. Missing markers, negative monotonic times and inconsistent clocks fail. The largest positive offset allowance of 0.1412 ms puts the extended worst live receipt at **63.8184 ms**. Every live result including allowance must be below 1000 ms. Monotonic and persisted gaps must both be positive and at most 3000 ms, except the deliberate outage which must demonstrate a breach.

| Sample in ms                             |    n |      Min |   Median |      p95 |      p99 |      Max |
| ---------------------------------------- | ---: | -------: | -------: | -------: | -------: | -------: |
| Normal live                              |  420 |    3.556 |   28.408 |   51.595 |   55.592 |   56.242 |
| Extended live                            | 1020 |    3.279 |   31.500 |   57.729 |   62.958 |   63.677 |
| Extended with all 50                     |  900 |    3.352 |   31.626 |   57.825 |   62.999 |   63.677 |
| Extended ordinary creation gaps          |   21 | 1792.567 | 1801.341 | 1805.781 | 1807.331 | 1807.331 |
| Extended reconnect to sync               |  210 |        8 |       31 |       33 |       33 |       33 |
| Extended replay age including disconnect |  230 |   20.760 |   41.288 | 1860.072 | 3664.443 | 3664.630 |

Both 50-client runs had zero missing, duplicate or reordered balls. Ordinary replay covered 30 receipts. Extended replay covered 30 after ten disconnects plus 200 after four restarts. Ball sequence and the sync barrier were checked before live continuation. All 10 and 26 respective persisted lines matched local generation and independent scoring checks. Replay age includes intentional offline time and is separate from live latency.

| Restart           | Added wait ms | Listener unavailable ms | Stop request to listen ms | Monotonic ball gap ms | Stored gap ms |
| ----------------- | ------------: | ----------------------: | ------------------------: | --------------------: | ------------: |
| Incomplete upload |             0 |                 677.694 |                   680.777 |              1798.809 |          1802 |
| Late graceful     |             0 |                 434.773 |                   438.060 |              2091.037 |          2091 |
| Forced kill       |           150 |                 565.544 |                   576.971 |              2090.434 |          2091 |
| Long outage       |          3200 |                3632.352 |                  3635.227 |          **4141.604** |      **4141** |

Listener downtime starts when the listener closes or, for a kill, at observed exit. The latter can undercount shutdown. The request interval includes termination, the wait and startup. The ball gap also includes elapsed time before shutdown. A single stopped writer **missed the three-second requirement** during the long outage. The harness passed by detecting that miss. These are samples, not worst-case bounds on the VM.

The public path retains its configured HTTPS origin check, six probes before and six after, and offset intersection. Calibrated runs now fail on negative corrected live latency or any upper endpoint reaching 1000 ms. Without calibration remote latency is diagnostic only. Synthetic skew, invalid probes, precision, drift, origin and threshold regressions passed locally. No authenticated public load or browser run was performed for this candidate. On production a read-only check found the previous release a5ae796, 2500 ms in both service file and process, and a 3 s automatic restart delay. Its 49 latest observed intervals ranged from 2498 to 2501 ms. An unchanged host override would invalidate this comparison.

### Commentary after retry changes

`npm run commentary` produced 100 verified local generations and zero final templates **for each** of 0, 1, 2, 3, 4, 6, wicket, wide and no-ball. No retries were necessary in the 900-job sample. Of 21,600 sampled candidates, 859 failed validation. For two runs “Dev Menon gets two runs from Adil Gill!” passed and `BAT gets six runs against BOWL.` failed. See the JSON for examples and timing by outcome. The worker's first call took 141.392 ms. Warm median/p95/p99/max were 0.341/0.476/1.518/1.850 ms for generation and 1.381/1.920/2.690/17.659 ms through validation, SQLite and publication. `npm run cold` saw five pending first balls followed by five independently checked local AI lines matching REST, 117.5–152.0 ms from transaction start and 559.5–721.8 ms from spawn.

The small neural model samples tokens per ball from a 36-example training set. Only 72 normalized forms appeared and 582/900 matched training wording. All wicket, wide and no-ball forms matched training. This is constrained generation with deterministic grammar and name insertion. It cannot demonstrate novel prose, general cricket understanding or acceptance by the judges. Only unresolved positions get one retry, preserving order. A simulated transient failure recovered and a mixed batch retried just the incorrect line. Persistent worker failure and invalid candidates produced two explicitly labeled non-AI score fallbacks. Two five-second timeouts can delay the commentary queue by about ten seconds plus scheduling. Live scoring continues. Every-ball AI coverage fails on any final fallback. Gemini failures affect chat, Ask and recaps separately.

## Development configuration verification · 27 December 2026 IST

The development dotenv loader and compiled scheduler both resolved 1800 ms with no shell override. The local production copy stayed byte-identical at 2500 ms. The build passed. On Windows loopback, a temporary copy of the compiled-service fixture took the development mode, overs and explicit tick from the local file, used temporary SQLite and test credentials, and disabled remote services. All five cold processes and all launches in both extended runs verified 1800 ms configured and effective. The cold WebSocket commentary patches matched REST and arrived 106–109 ms after ball creation.

The first 50-client extended run exited 1. All 26 stored lines passed factual validation and all 230 missed balls replayed in order, but the cross-process wall-clock minimum was −5 ms. The latency result is invalid. Short restart gaps were 1803, 2094 and 2079 ms. The deliberate outage produced 4140 ms.

The second run used temporary instrumentation measuring live receipt with same-host `process.hrtime.bigint()` from immediately before the scoring transaction through the client message handler. It retained wall measurements for comparison, including 45 negative readings. Across 1,020 live receipts, monotonic min/median/p95/p99/max were 2.64/31.54/56.03/62.68/65.30 ms. All 230 missed balls replayed with no missing, duplicate or reordered deliveries. All 26 stored lines were verified local generations, zero fallbacks. Normal creation gaps over 21 intervals had median 1799 ms, p95 1807 ms and maximum 1813 ms. Gaps with an unfinished request, late graceful stop and forced termination were 1807, 2104 and 2068 ms. The prolonged stop still breached the target at 4156 ms. These are local samples. That experiment used temporary instrumentation. The permanent harness and its results are described above.

## Release review · 27 December 2026 IST

**Local only.** [Earlier measurements](docs/round2-review.json) on Windows x64 10.0.26300, Ryzen 7 6800H, Node 26.13.1, npm 11.20.0. All test databases were disposable. No external model, installation or deployment. Host process and listener checks before and after the rerun found no matching leftover project fixtures, runners or Playwright browsers. No processes needed termination. The older timing and model samples below remain separate.

### Findings that changed the candidate

- A partial HTTP body kept the old shutdown waiting for 1,307 ms until the test client disconnected. The clock had already stopped. Shutdown now gives HTTP requests 250 ms to finish, then closes remaining connections. Interrupted writes can have uncertain results. Recheck persisted state before resubmitting. Backups and other work can still prolong exit.
- The first fixture forced process exit after disconnect and measured graceful downtime from the final HTTP close event. That could miss part of the drain. The revised child exits naturally. The graceful timestamp is taken when the listener has stopped accepting connections, before awaiting the drain. For a kill it is still the parent's observation of exit. Request-to-listen includes the stop request, exit, restart wait and startup. Neither measure includes client reconnect.
- The old health threshold could allow 7.2 s at the candidate cadence or 10 s at the previous setting. A running service now returns 503 above 3 s of current delivery age. The admin endpoint reports the same delay and both configured and effective tick values. A successful health poll cannot rule out an earlier missed deadline.
- At the earlier review both ignored local environment copies specified 2500 ms. No new commentary override was found. The host's effective service configuration was not checked. See [deployment and rollback](DEPLOYMENT.md).

### Earlier load and restart checks

`npm run load` and `npm run load -- --restarts --extended --detail` passed. These use one loopback clock and 50 clients. As before, live time runs from pre-commit creation to client receipt. The new check includes the initial interval in normal gap statistics, rejects commentary arriving before its ball and compares all 10 and 26 final REST rows respectively with the observed sequence and timestamps after the opening cursor. All 36 stored lines passed the independent factual checks. These tests do not require that an offline socket receive every intermediate patch.

| Observation, ms                            |    n |  Min | Median |  p95 |  p99 |  Max |
| ------------------------------------------ | ---: | ---: | -----: | ---: | ---: | ---: |
| Ordinary live                              |  420 |    6 |     93 |  125 |  136 |  138 |
| Extended live                              | 1020 |    3 |     96 |  128 |  137 |  139 |
| Extended live with all 50                  |  900 |    3 |     99 |  129 |  137 |  139 |
| Extended normal creation gaps              |   21 | 1786 |   1802 | 1813 | 1815 | 1815 |
| Extended reconnect to sync                 |  210 |   16 |     76 |   84 |   85 |   86 |
| Extended replay age including offline time |  230 |   59 |    160 | 1908 | 3714 | 3715 |

No missing, duplicate or reordered balls in either run. The ordinary run replayed 30 missed balls. The extended run replayed 30 after ten client disconnects and 200 after four process restarts. The following table covers the extended run on the compiled service with 1800 ms ticks. The harness simulates the supervisor delay and deliberately waits for a missed ball before reconnecting.

| Scenario                              | Age at stop ms | Added wait ms | Unavailable ms | Request to listen ms | Ball gap ms |
| ------------------------------------- | -------------: | ------------: | -------------: | -------------------: | ----------: |
| Early graceful with incomplete upload |            719 |             0 |           1194 |                 1203 |        1923 |
| Late graceful                         |           1663 |             0 |            924 |                  938 |        2602 |
| Forced termination                    |           1508 |           150 |           1128 |                 1152 |        2661 |
| Prolonged outage                      |            509 |          3200 |           4117 |                 4128 |    **4638** |

Three short samples met the deadline. The prolonged outage missed it. A single stopped writer cannot sustain cadence. No test bounds the worst possible pause or measures the new release on the public network.

### Does this meet the AI requirement?

The stated criterion calls for one grounded AI line per ball without holding up delivery. The [worker](server/language.ts) trains a neural next-word predictor and performs inference for each outcome, including repeats. Validation, final name substitution and the score template are deterministic. This is genuine but highly constrained local generation. It does not establish compliance with any additional requirement for a specific provider, general-purpose LLM, original wording or guaranteed coverage during failure. No such additional condition was found in the local matrix or API. The original judging document was unavailable.

The first benchmark rechecked outputs with the production validation function. The new [independent check](tests/grounding.ts) also tests the displayed names and roles, run count, dismissal or extra against scoring fields. The new 900-job run yielded 100 verified generations and zero final fallbacks for each of nine outcomes. Of 21,600 candidate samples, 856 failed the grammar. For example, on a single, “Aarav Nair scores one run off Adil Gill.” passed while `BAT takes four runs off BOWL.` failed. The [raw file](docs/round2-review.json) includes both examples and timings for each outcome.

After replacing names with role tokens and ignoring final punctuation, only **72 distinct wordings** appeared. **567 of 900** matched a training example for that outcome. All wickets, wides and no-balls used familiar phrasing, with just two, three and three forms respectively. Training overlap is expected given the grammar. The benchmark measures coverage and factual consistency on the supported outcomes. It does not measure generalization to unseen cricket events.

The first worker round trip was 295.648 ms. Warm median, p95, p99 and maximum were 0.608, 1.080, 1.860 and 3.362 ms. Through SQLite and the publication callback those warm times were 2.079, 2.922, 3.930 and 5.338 ms. In five fresh compiled processes, pending ball receipt took 17–27 ms after creation. The final line arrived after 242, 239, 246, 320 and 237 ms respectively, or 1,035–1,193 ms from process launch. All matched REST. Remote failure leaves local generation available. Worker failure or no valid candidate still yields a **non-AI fallback**, which misses a strict every-ball requirement for that delivery.

All 39 Node tests and 12 Chrome cases passed with clean exits. Formatting, TypeScript, lint and the standalone build passed with existing Lucide build warnings. Commands include `npm run commentary` and `npm run cold` in addition to the local suite and extended command above.

## Earlier Round 2 local candidate · 27 December 2026 IST

**Local only.** [Recorded outputs](docs/round2-local.json) · [Coverage](REQUIREMENTS.md) · [Release plan](DEPLOYMENT.md). Windows x64 10.0.26300, Ryzen 7 6800H, Node 26.13.1, npm 11.20.0, installed Chrome via Playwright. Disposable SQLite, no external AI or push traffic. The public results further down are historical. This review used the repository requirements, API and requested Round 2 criteria. No separate original judging document was present in the tracked files.

### Cadence and downtime

The read-only local snapshot through seq 186 confirms 3,240 ms at seq 98. There is no trace partitioning that gap into shutdown, startup and time already elapsed since seq 97. The old service advanced on startup, then started a relative interval. Two synchronous bcrypt hashes delayed readiness with an admin configured. Three local measurements of the old app construction alone took 817, 751 and 705 ms. The old unit also waited 3 s on automatic failure, which by itself exhausted the deadline. That delay cannot be attributed to the planned restart from ledger timestamps.

The candidate reserves the admin address and hashes asynchronously, gates admin login on completion, aborts remote requests at shutdown, recovers the persisted deadline, and uses a monotonic timer with a short transaction retry. With those changes at **2,500 ms**, an initial compiled-process trial still failed the timing assertion. A late graceful restart and a forced exit produced 3,183 and 3,079 ms gaps respectively, with 814 and 850 ms of measured listener downtime. A 3,200 ms deliberate wait produced 4,511 ms. Normal gaps peaked at 2,513 ms. This motivated the **1,800 ms default** and a proposed 150 ms automatic restart delay. Both private local environment files selected 2,500 ms at the time. The VM configuration is unknown.

The restart harness starts a compiled service child with a temporary file, loopback listener, real cost-12 admin hashing and local generation. It closes via IPC or kills that process, waits for exit, then launches a new owner on the same port and file. A timer delay approximates supervision. No systemd, Caddy, TLS, production backup or VM is involved. Each row below measures a complete gap between actual creation timestamps. Unavailability starts at HTTP close on graceful runs or parent observation of exit on a kill, ending at the new listening callback. It can understate the time unreachable. Request-to-listen includes teardown. No timestamps are backdated.

| Run and stop       | Age at request ms | Added wait ms | Unavailable ms | Request to listen ms | Ball gap ms | All 50 resynced after reconnect ms |
| ------------------ | ----------------: | ------------: | -------------: | -------------------: | ----------: | ---------------------------------: |
| Standard early     |               702 |             0 |            779 |                  785 |        1807 |                                 90 |
| Standard late      |              1662 |             0 |            770 |                  776 |        2438 |                                 68 |
| Standard kill      |              1511 |           150 |            874 |                  891 |        2403 |                                 87 |
| Standard prolonged |               502 |          3200 |           4057 |                 4065 |    **4568** |                                 90 |
| Extended early     |               700 |             0 |            725 |                  731 |        1805 |                                 69 |
| Extended late      |              1654 |             0 |            719 |                  724 |        2379 |                                 79 |
| Extended kill      |              1503 |           150 |            882 |                  900 |        2404 |                                 85 |
| Extended prolonged |               510 |          3200 |           3757 |                 3761 |    **4271** |                                 75 |

All six short restarts stayed within 3 s locally. Both intentional long outages exceeded it, as expected by the test. A single process cannot publish while stopped. A slow drain, disk stall, backup, CPU contention, cold VM, clock correction or failed supervisor can exceed the margin. Reopening an overdue ledger issues one new ball and resumes real time. The target is not guaranteed.

### Fifty simultaneous WebSockets

Run `npm run build`, then `npm run load`, `npm run load -- --restarts --detail` and `npm run load -- --restarts --extended --detail`. The ordinary test shares a process with the clients. Restart tests use separate service processes. All use one clock and a single IP. Latency runs from server timestamp before commit to the client message handler, excluding display time. The 10 intentionally offline clients miss three balls each. In each restart trial all 50 wait for one new committed ball before reconnecting on each of four restarts. Each client checks every integer seq, and the synced barrier must agree with the last applied ball. No missing, duplicate or reordered balls in these windows. The full 50 received 300, 500 and 900 live observations respectively. Internet latency, reconnect backoff and indefinite uptime are outside this measurement.

| Observation in ms                              |    n |  Min | Median |  p95 |  p99 |  Max |
| ---------------------------------------------- | ---: | ---: | -----: | ---: | ---: | ---: |
| Ordinary live                                  |  420 |    4 |     49 |  113 |  129 |  129 |
| Standard restart trial live                    |  620 |    5 |     94 |  126 |  139 |  140 |
| Extended restart trial live                    | 1020 |    5 |     62 |  127 |  140 |  143 |
| Extended reconnect initiation to sync          |  210 |   17 |     58 |   69 |   70 |   70 |
| Extended replay age including time offline     |  230 |   32 |    126 | 1892 | 3691 | 3691 |
| Ordinary gaps between received ball timestamps |    8 | 1793 |   1795 | 1812 | 1812 | 1812 |
| Standard normal gaps excluding restarts        |   12 | 1783 |   1803 | 1813 | 1813 | 1813 |
| Extended normal gaps excluding restarts        |   20 | 1791 |   1801 | 1813 | 1815 | 1815 |

Across the three candidate runs, 2,060 live receipts and 490 replays were checked separately. The paged replay race test injects seq 301 twice, state and commentary during a 299-ball replay. It observes 2–301 once in order, then state, commentary and sync. Chrome also drops a ball and duplicates the next to exercise REST repair.

### Per-ball generation

The earlier snapshot contains all 14 fallbacks through seq 186. Six had eight attempts in the 60 seconds strictly before creation (seq 15, 16, 17, 21, 23, 24), matching the non-priority minute ceiling. This is circumstantial because dispatch is asynchronous. Earlier code permanently finalized misses, including invalid phrases, and could finish patches out of sequence. Attempt timestamps cannot identify the precise failure of every job. The old 270 AI statuses through 284 include cache reuse. They are not 270 independent generations.

`npm run commentary` sent 900 independent jobs through the real local worker, ordered storage update and publication callback. For each outcome, 100 generated, zero final fallbacks. Of 21,600 sampled candidate sentences, **910 failed the grammar**. The benchmark inspects all candidates, including those after the first valid one. Only one verified result is stored per ball. The table gives real samples and warm time through the callback. Raw rejected examples retain the model's player tokens.

| Outcome | Generated | Fallback | Invalid candidates | Warm p95 ms | Accepted                                      | Rejected                                         |
| ------- | --------: | -------: | -----------------: | ----------: | --------------------------------------------- | ------------------------------------------------ |
| 0       |       100 |        0 |                274 |       3.119 | Aarav Nair gets no run against Adil Gill.     | `BAT takes no run off BOWL.`                     |
| 1       |       100 |        0 |                 81 |       3.031 | Aarav Nair scores one run off Adil Gill.      | `BAT adds one run off BOWL bowls BAT!`           |
| 2       |       100 |        0 |                 75 |       3.128 | Dev Menon adds two runs against Adil Gill!    | `BAT bowls two BAT from two runs off BOWL.`      |
| 3       |       100 |        0 |                 70 |        3.29 | Dev Menon takes three runs from Adil Gill.    | `BAT gets three runs from BOWL bowls a no-ball!` |
| 4       |       100 |        0 |                 76 |       3.105 | Aarav Nair adds four runs from Adil Gill.     | `BAT adds four runs four runs off BOWL.`         |
| 6       |       100 |        0 |                 69 |       3.175 | Aarav Nair scores six runs against Adil Gill. | `BAT gets from runs off BOWL!`                   |
| W       |       100 |        0 |                116 |       3.001 | Nikhil Jain dismisses Dev Menon bowled!       | `BOWL dismisses BAT bowled one BOWL.`            |
| Wd      |       100 |        0 |                 73 |       3.134 | Nikhil Jain bowls a wide!                     | `BOWL delivers a wide no wide!`                  |
| Nb      |       100 |        0 |                 76 |       2.879 | Nikhil Jain sends down a no-ball.             | `BOWL scores a no-ball!`                         |

| Timing in ms                                                             |   n |   Min | Median |   p95 |   p99 |   Max |
| ------------------------------------------------------------------------ | --: | ----: | -----: | ----: | ----: | ----: |
| Warm worker round trip                                                   | 899 | 0.295 |  0.621 | 1.139 | 2.281 | 4.529 |
| Warm queue pickup through callback, including candidate audit and SQLite | 899 | 1.144 |  2.027 | 3.132 | 4.554 | 7.072 |

The first worker round trip including training took 237.889 ms and the callback arrived after 311.657 ms. These sequential jobs exclude time waiting behind another batch. Separately, `npm run cold` launched five fresh compiled processes, each with a new ledger and one local WebSocket replaying from zero. The first ball arrived pending after 20, 12, 13, 11 and 11 ms from creation. Final generated seq 1 patches arrived after **162, 157, 231, 188 and 209 ms** respectively. Spawn to final receipt took 818, 802, 773, 722 and 733 ms. All five matched REST replay. Four opening outcomes were singles and one was a four.

The model learns from 36 short sentences. It can repeat wording and has no knowledge of direction, tactics or context beyond the supplied outcome. Player slots come from the committed delivery. There is no sentence cache in the new path. Factual pending and fallback text is a template. Tests force an unavailable worker and a batch containing only invalid candidates, producing **two explicit fallbacks**. Wrong counts, invented direction and swapped roles are rejected. A five-second worker timeout, unavailable worker or exhaustion of all candidates can still prevent an AI line. Final fallbacks are not retried. Remote 429 testing produced nine generated lines across nine outcomes while chat failed closed. A stalled decoder and remote summary left six score frames and settlement available before the ordered patches. No external Gemini calls were made.

### Additional verification

`npm run format`, `npm run check` and `git diff --check` completed cleanly. `npm run secrets` found no known secrets or configured signatures in the Git objects, index and available public build. That scope does not certify untracked source or future commits.

37 Node tests and 12 Chrome cases passed. The first Playwright run printed 12 successful cases but hung during teardown and was interrupted. Replacing the external web server command with a worker-owned disposable fixture on an ephemeral port fixed exit on two complete runs. The latest run included offline AI labels, manifest start URL, icon dimensions, stale score and reconnect. A standalone build exited 0 with existing Lucide directive warnings. The simulator retry test deliberately logs one failed transaction. See [the matrix](REQUIREMENTS.md) for device and distributed gaps.

---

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
