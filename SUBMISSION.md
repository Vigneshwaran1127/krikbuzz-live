# Submission preparation

**Candidate** Vigneshwaran G. · Full Stack Developer — Build

**Repository** [github.com/Vigneshwaran1127/krikbuzz-live](https://github.com/Vigneshwaran1127/krikbuzz-live)

**Public application** [https://krikbuzz-live.129-153-124-89.sslip.io](https://krikbuzz-live.129-153-124-89.sslip.io)

## Three-line description

```text
Krikbuzz Live simulates T20 cricket with live scores, over predictions, rankings, moderated chat and grounded match Q&A.
I built it with React, TypeScript, Node.js, SQLite, replayable WebSockets and Gemini Flash-Lite.
Next I’d reduce delivery delays on slow networks and automate off-host backup verification.
```

## Release evidence

All mandatory endpoints were exercised on the [live service](https://krikbuzz-live.129-153-124-89.sslip.io). Fan and admin checks, immutable picks and settlement, leaderboard updates, moderation, grounded score and refusal, live AI commentary, reconnect, responsive views and service restart passed the tested scenarios. [The evidence](TEST_REPORT.md) and [requirement matrix](REQUIREMENTS.md) detail the limits.

- 11 unit, 17 integration and 11 local Chrome tests passed. Production used a separate fresh browser context.
- With 50 simultaneous WSS clients and 10 reconnects there were no missing, repeated or reordered balls. The longer external run measured an estimated 250 ms p95, 1,178 ms maximum and 17 of 820 live receipts at or above a second. Absolute sub-second delivery is only partially met. A controlled restart produced one 3.24 s interval.
- Oracle Always Free VM and SQLite on a 50 GB volume. Expected additional spend through January 31 is US$0 within free allowances. Free infrastructure can be reclaimed. The IP-based DNS name and future availability depend on the VM and third-party DNS. Monitor the [operational limits](DEPLOYMENT.md).
- Free-tier Gemini is locally capped at 10 requests/min and 400 rolling 24-hour attempts. Equivalent deliveries reuse validated AI phrases. Fallback is labeled. Chat fails closed when classification is unavailable. Three-highlight recaps and the offline shell were observed. Push and microphone tests used mocks only. Redis was deferred.

## Before submitting

- Reopen both links on the intended network. Preserve them after submission. No new account access is needed for the current deployment.
- Review every source file personally. Rehearse [WALKTHROUGH.md](WALKTHROUGH.md). Disclose AI assistance accurately.
- Submit both URLs personally before 27 December 2026 at 23:59 IST. The internal target is 21:00 IST. No form or attestation has been submitted.
