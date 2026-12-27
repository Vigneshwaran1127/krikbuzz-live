# Krikbuzz Live HTTP and WebSocket contract

Public base URL [https://krikbuzz-live.129-153-124-89.sslip.io](https://krikbuzz-live.129-153-124-89.sslip.io). All games, teams, scores and player statistics are simulated.

Send JSON with `Content-Type: application/json`. The single public match identifier is `demo`. Use `Authorization: Bearer <token>` where a fan or admin is required. A fan endpoint also accepts an admin. Numbers are JSON numbers. All timestamps exposed by the match feed are Unix milliseconds. Server time decides locks.

## Routes

| Method and path                         | Access | Input                                                                                 | Successful result                                                                                                                                                                                     |
| --------------------------------------- | ------ | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/health                         | Public | None                                                                                  | 200 `{"status":"ok"}`                                                                                                                                                                                 |
| POST /api/auth/signup                   | Public | email, password, name                                                                 | 201 `{token,user}`                                                                                                                                                                                    |
| POST /api/auth/login                    | Public | email, password                                                                       | 200 `{token,user}`                                                                                                                                                                                    |
| GET /api/me                             | Fan    | None                                                                                  | 200 `{user}`                                                                                                                                                                                          |
| GET /api/matches                        | Public | None                                                                                  | 200 array of Match with id, status live, simulated true and teams                                                                                                                                     |
| GET /api/matches/:id                    | Public | None                                                                                  | 200 `{match,balls,chat,leaderboard,summaries,moderation,vapid}`, latest 50 balls and 50 messages, last two summaries, moderation configured flag and public push key or empty string                  |
| GET /api/matches/:id/balls?since=100    | Public | Optional non-negative integer, default 0                                              | 200 `{balls:Ball[]}`, every seq greater than since through the request high-water mark, ascending                                                                                                     |
| GET /api/matches/:id/history?before=100 | Public | Required non-negative integer                                                         | 200 `{balls:Ball[]}`, up to 50 immediately preceding deliveries, ascending                                                                                                                            |
| POST /api/matches/:id/predictions       | Fan    | innings 1 or 2, integer over from 1 to match limit, bucket, optional positive cycleId | 201 `{prediction:Prediction}`                                                                                                                                                                         |
| GET /api/matches/:id/predictions        | Fan    | None                                                                                  | 200 `{predictions:Prediction[]}`, own latest 100 by cycle, innings and over descending                                                                                                                |
| GET /api/matches/:id/leaderboard        | Public | None                                                                                  | 200 `{leaderboard:Rank[]}`, across demo cycles                                                                                                                                                        |
| GET /api/matches/:id/chat               | Public | None                                                                                  | 200 `{messages:Chat[]}` up to 50, oldest first                                                                                                                                                        |
| POST /api/matches/:id/chat              | Fan    | text, 1–300 trimmed characters                                                        | 201 `{message:Chat}`                                                                                                                                                                                  |
| POST /api/matches/:id/ask               | Public | question, 1–250 trimmed characters                                                    | 200 `{answer,seq,ai}`, including unsupported questions                                                                                                                                                |
| POST /api/matches/:id/simulate          | Admin  | Empty object or optional outcome                                                      | 200 `{ball:Ball}`, commits one extra delivery                                                                                                                                                         |
| GET /api/matches/:id/admin              | Admin  | None                                                                                  | 200 `{seq,cycleId,running,clients,active,pending,commentaryFailures,enabled,quota:{day,minute},failures,health,rss,cpu:{user,system},ageMs,configuredTickMs,tickMs,uptime,storage,limits,cooldownMs}` |
| POST /api/matches/:id/push              | Fan    | endpoint, keys with auth and p256dh from a browser subscription                       | 200 `{"subscribed":true}`                                                                                                                                                                             |
| DELETE /api/matches/:id/push            | Fan    | endpoint                                                                              | 200 `{"subscribed":false}`, removes owned endpoint if present                                                                                                                                         |

## Data types

The full TypeScript definitions are in [shared/game.ts](shared/game.ts). Display name must be 2–40 characters with letters, marks, digits, spaces or basic punctuation. Email is trimmed and case folded. Passwords require at least 8 characters, at most 72 UTF-8 bytes, a letter and a digit at signup. Password hashes and provider keys are never sent.

```ts
type User = { id: number; name: string; email: string; role: "fan" | "admin" };
type Prediction = {
  cycleId: number;
  innings: number;
  over: number;
  bucket: "0-5" | "6-10" | "11+";
  actual: null | "0-5" | "6-10" | "11+";
  points: null | 0 | 3 | 10;
};
type Rank = {
  name: string;
  userId: number;
  points: number;
  played: number;
  correct: number;
};
type Chat = { id: number; name: string; text: string; timestamp: number };
type Summary = {
  cycleId: number;
  innings: number;
  highlights: string[];
  ai: boolean;
};
type Match = {
  matchId: "demo";
  cycleId: number;
  seq: number;
  limit: number;
  cards: Card[];
  result: string;
  updated: number;
};
type Card = {
  team: number;
  runs: number;
  wickets: number;
  legal: number;
  extras: number;
  wides: number;
  noBalls: number;
  striker: number;
  partner: number;
  partnership: number;
  started: number;
  overRuns: number;
  fall: string[];
  finished: boolean;
  batting: {
    name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    out: string;
  }[];
  bowling: { name: string; runs: number; balls: number; wickets: number }[];
};
type Ball = {
  type: "ball";
  matchId: "demo";
  cycleId: number;
  seq: number;
  innings: number;
  over: number;
  ball: number;
  outcome: 0 | 1 | 2 | 3 | 4 | 6 | "W" | "Wd" | "Nb";
  batsman: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  batterRuns: number;
  extras: number;
  extrasType: null | "wide" | "no-ball";
  isLegal: boolean;
  isWicket: boolean;
  wicketType: null | "bowled";
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  overRuns: number;
  overEnd: boolean;
  inningsEnd: boolean;
  target: number;
  need: number;
  left: number;
  required: number;
  timestamp: number;
  commentary: string;
  commentaryStatus: "pending" | "fallback" | "ai";
  commentarySource?: "local-neural" | "score";
};
```

The candidate reports the validated environment value in admin `configuredTickMs` and the scheduled period in `tickMs` (maximum 2500). During simulation a current delivery age over 3000 ms sets admin `health` to `delayed` and returns 503 from public health. The normal health response is unchanged.

In the local candidate, a pending ball displays the factual score line. Only a validated local generation gets `ai` and `local-neural`. Failure retains `score` with `fallback`. Older rows may lack a source and their AI wording may have been reused. Neither the ball shape required by existing clients nor the sequence changes. Admin `commentaryFailures` counts local generation fallbacks since startup. `enabled`, `active`, `failures` and quota concern Gemini, which remains separate.

Team indexes 0 and 1 denote Chennai and Mumbai. Cards are in innings order. Chase fields target, need and required are zero until the chase begins. An over is one-based. The first legal delivery of over 5 is displayed 4.1. Illegal deliveries repeat the upcoming ball number. Use seq for identity. A prediction without cycleId uses the current cycle at commit. Send the observed cycleId to guard a stale page. An unplayed over is void if the innings ends early.

## Examples

```sh
curl http://localhost:3000/api/health
curl -H 'Content-Type: application/json' -d '{"name":"Cricket Fan","email":"fan@example.org","password":"ExampleOnly123!"}' http://localhost:3000/api/auth/signup
curl -H 'Content-Type: application/json' -d '{"email":"fan@example.org","password":"ExampleOnly123!"}' http://localhost:3000/api/auth/login
curl http://localhost:3000/api/matches
curl 'http://localhost:3000/api/matches/demo/balls?since=100'
curl -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"innings":1,"over":5,"bucket":"6-10"}' http://localhost:3000/api/matches/demo/predictions
curl http://localhost:3000/api/matches/demo/leaderboard
curl -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"text":"Great delivery!"}' http://localhost:3000/api/matches/demo/chat
curl -H 'Content-Type: application/json' -d '{"question":"Who is the top scorer?"}' http://localhost:3000/api/matches/demo/ask
curl -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{}' http://localhost:3000/api/matches/demo/simulate
```

These are POSIX shell examples. Set the token variables privately. Choose a future over for your actual running match. Never use the sample password for a real account.

## WebSocket

Connect to `ws://localhost:3000/ws?matchId=demo&since=100` or use `wss` on HTTPS. Replace 100 with the last applied seq. Omit since for live only. Invalid or future cursors, unknown rooms, disallowed origins and full rooms reject the handshake with 400. The stream is read-only. WebSocket compression is optional for large public match state frames. Live balls are sent uncompressed. The JSON contract is identical with or without the extension. Send writes through HTTP. Client application data closes the socket with 1008. A replay gap can close with 1011. Reconnect with backoff after disconnection.

| Type            | Other fields                                                 | Meaning                                                                  |
| --------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------ |
| ball            | Ball as above, e.g. seq 101                                  | Only event advancing the cursor                                          |
| commentary      | seq, commentary, commentaryStatus, optional commentarySource | Replace commentary on that ball                                          |
| match_state     | match, optional synced true                                  | Full state after each live ball and synchronization barrier after replay |
| prediction      | cycleId, innings, over                                       | Reload own picks after settlement                                        |
| leaderboard     | leaderboard array                                            | Replace public standings                                                 |
| chat            | message                                                      | Append once per message id                                               |
| innings_summary | summary                                                      | Upsert by cycleId and innings                                            |

## Error envelope

HTTP API errors return `{"error":"message"}`. Codes include 400 for malformed or invalid fields, 401 for missing, bad or expired credentials, 403 for admin or origin violations, 404 for unknown routes or matches, 409 for duplicate signup or duplicate, stale or locked over, 413 above 8 KiB, 422 for disallowed chat, 429 for throttling, 500 for unexpected service errors and 503 for unavailable moderation, push or stalled health. A broken replay response must be retried from the last applied cursor.

Per-minute IP limits are 10 signups, 15 logins, 30 asks and 30 REST replays. Admin ticks are limited to 10 per IP per 10 seconds. Push creation allows 5 per user per minute. Chat permits 5 valid submissions per user in a sliding 10 seconds, including rejected moderation attempts. Prediction submission allows 60 per user per minute. WebSocket upgrades return 429 after 240 attempts per minute or at 128 active connections per source IP. These counters live in the single process. Rolling Gemini attempt counts persist across restarts.
