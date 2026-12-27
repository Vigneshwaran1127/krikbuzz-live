# Submission preparation

**Candidate** Vigneshwaran G. · Full Stack Developer — Build

**Repository** [github.com/Vigneshwaran1127/krikbuzz-live](https://github.com/Vigneshwaran1127/krikbuzz-live)

**Public application** [https://krikbuzz-live.129-153-124-89.sslip.io](https://krikbuzz-live.129-153-124-89.sslip.io)

## Three-line description

Use after the candidate is deployed and verified. The current release still uses Gemini phrase reuse.

```text
Krikbuzz Live simulates T20 cricket with replayable live scores, predictions, rankings, moderated chat and scorecard Q&A.
React, TypeScript, Node.js and SQLite power the match. A small local neural model generates commentary with a labeled score fallback.
Next I’d improve recovery during outages and automate off-host backup checks.
```

## Historical release evidence

The new scheduler, replay changes and local neural commentary are pending release approval. Do not present local results as public verification. See [the current report](TEST_REPORT.md).

All mandatory endpoints were exercised on the [live service](https://krikbuzz-live.129-153-124-89.sslip.io). Fan and admin checks, immutable picks and settlement, leaderboard updates, moderation, grounded score and refusal, live AI commentary, reconnect, responsive views and service restart passed the tested scenarios. [The evidence](TEST_REPORT.md) and [requirement matrix](REQUIREMENTS.md) detail the limits.

- 12 unit, 18 integration and 11 local Chrome tests passed. Production used a separate fresh browser context.
- With 50 simultaneous WSS clients and 10 reconnects there were no missing, repeated or reordered balls. Three extended public tests of release a5ae796 measured 211, 220 and 269 ms at p95. All 2,463 live receipts were under one second, including the 572 ms maximum. The clock-adjusted upper bound was 695 ms. This is a measured result on one network. A controlled restart produced one 3.24 s interval.
- Oracle Always Free VM and SQLite on a 50 GB volume. Expected additional spend through January 31 is US$0 within free allowances. Free infrastructure can be reclaimed. The IP-based DNS name and future availability depend on the VM and third-party DNS. Monitor the [operational limits](DEPLOYMENT.md).
- Free-tier Gemini is locally capped at 10 requests/min and 400 rolling 24-hour attempts. Equivalent deliveries reuse validated AI phrases. Fallback is labeled. Chat fails closed when classification is unavailable. Three-highlight recaps and the offline shell were observed. Push and microphone tests used mocks only. Redis was deferred.

## Before submitting

- Reopen both links on the intended network. Preserve them after submission. No new account access is needed for the current deployment.
- Review every source file personally. Rehearse [WALKTHROUGH.md](WALKTHROUGH.md). Disclose AI assistance accurately.
- Submit both URLs personally before 27 December 2026 at 23:59 IST. The internal target is 21:00 IST. No form or attestation has been submitted.
