// Opt-in check for this owner's deployment. Creates a labeled fan, one pick and one chat message.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { parse } from "dotenv";
import { WebSocket } from "ws";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import {
  upcoming,
  type Match,
  type Ball,
  type Chat,
  type Rank,
} from "../shared/game.js";
const env = parse(readFileSync(".env.production"));
const origin = env.PUBLIC_ORIGIN;
assert.ok(
  origin.startsWith("https://") && origin === process.argv[2],
  "Pass the configured HTTPS origin to authorize this production test",
);
const prefix = "/api/matches/demo";
async function call(
  path: string,
  expected = 200,
  body?: object,
  token?: string,
) {
  const res = await fetch(origin + path, {
    method: body ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      Origin: origin,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (res.status !== expected)
    throw Error(path + " expected " + expected + " got " + res.status);
  return res.json();
}
const auth = "/api/auth/";
const fanPath = ".tmp/check-fan.json";
mkdirSync(".tmp", { recursive: true });
if (!existsSync(fanPath))
  writeFileSync(
    fanPath,
    JSON.stringify({
      name: "Match QA",
      email: "qa-" + randomBytes(10).toString("hex") + "@example.org",
      password: randomBytes(18).toString("hex") + "A1",
    }),
    { mode: 0o600, flag: "wx" },
  );
const fan = JSON.parse(readFileSync(fanPath, "utf8"));
const mode = process.argv[3] ?? "status";
assert.ok(["contracts", "status", "repeat", "after"].includes(mode));
if (mode === "contracts") {
  const signup = await call(auth + "signup", 201, { ...fan, role: "admin" });
  assert.equal(signup.user.role, "fan");
  await call(auth + "signup", 409, fan);
  await call(auth + "login", 401, { ...fan, password: "Incorrect9" });
  console.log("PASS fan signup, duplicate prevention, incorrect login");
}
const { token, user } = await call(auth + "login", 200, fan);
assert.equal(user.role, "fan");
const admin = await call(auth + "login", 200, {
  email: env.ADMIN_EMAIL,
  password: env.ADMIN_PASSWORD,
});
assert.equal(admin.user.role, "admin");
const stats = () => call(prefix + "/admin", 200, undefined, admin.token);
const current = await stats();
console.log("PASS logins, current service metrics", JSON.stringify(current));

assert.equal((await call("/api/me", 200, undefined, token)).user.id, user.id);
await call("/api/me", 401);
const page = (await call(prefix + "/history?before=" + current.seq)).balls;
assert.equal(page.at(-1).seq, current.seq - 1);
const snapshot = await call(prefix);
console.log(
  "PASS identity, history and snapshot",
  page.length,
  snapshot.match.cycleId,
  snapshot.summaries.map((s: { ai: boolean; highlights: string[] }) => ({
    ai: s.ai,
    lines: s.highlights?.length,
  })),
);
if (mode === "status") process.exit(0);
if (mode === "after") {
  const before = JSON.parse(readFileSync(".tmp/before.json", "utf8"));
  const history = await call(prefix + "/balls?since=" + (before.seq - 1));
  assert.equal(history.balls[0].timestamp, before.time);
  assert.ok(current.seq > before.seq);
  assert.ok(
    (await call(prefix + "/chat")).messages.some(
      (m: Chat) => m.id === before.chat,
    ),
  );
  assert.ok(
    (
      await call(prefix + "/predictions", 200, undefined, token)
    ).predictions.some(
      (p: { cycleId: number; innings: number; over: number }) =>
        p.cycleId === before.pick.cycleId &&
        p.innings === before.pick.innings &&
        p.over === before.pick.over,
    ),
  );
  console.log(
    "PASS persistent login, seq, replay, chat, pick after restart",
    before.seq,
    current.seq,
  );
  process.exit(0);
}
await call(prefix + "/simulate", 401, {});
await call(prefix + "/simulate", 403, {}, token);
await call(prefix + "/admin", 403, undefined, token);
await call(prefix + "/chat", 401, { text: "Test" });
await call(prefix + "/chat", 422, { text: "idiot" }, token);
await call(
  prefix + "/predictions",
  400,
  { innings: 1, over: 1, bucket: "invalid" },
  token,
);
console.log(
  "PASS protected routes, admin guards, input validation and chat rejection",
);
const match: Match = (await call(prefix)).match;
const ws = new WebSocket(
  origin.replace(/^https/, "wss") + "/ws?matchId=demo&since=" + match.seq,
  { origin },
);
const events = new Set<string>();
ws.on("message", (data) => events.add(JSON.parse(data.toString()).type));
try {
  await once(ws, "open", { signal: AbortSignal.timeout(15000) });
  const simulated = await call(prefix + "/simulate", 200, {}, admin.token);
  assert.ok(simulated.ball.seq > match.seq);
  const m: Match = (await call(prefix)).match;
  const target = upcoming(m);
  assert.ok(target, "No upcoming over. Wait for next cycle.");
  const input = { ...target, bucket: "6-10" };
  const pick = (await call(prefix + "/predictions", 201, input, token))
    .prediction;
  await call(prefix + "/predictions", 409, input, token);
  console.log(
    "PASS admin simulation, prediction and duplicate prevention",
    pick,
  );
  const msg = (
    await call(
      prefix + "/chat",
      201,
      { text: "Good luck to both teams! Enjoy the simulation." },
      token,
    )
  ).message;
  assert.ok(
    (await call(prefix + "/chat")).messages.some((v: Chat) => v.id === msg.id),
  );
  const answer = await call(prefix + "/ask", 200, {
    question: "What is the current score?",
  });
  const fact: Ball = (await call(prefix + "/balls?since=" + (answer.seq - 1)))
    .balls[0];
  assert.ok(
    answer.answer.includes(fact.totalRuns + "/" + fact.totalWickets) ||
      fact.inningsEnd,
  );
  const unsupported = await call(prefix + "/ask", 200, {
    question: "Invent a final score.",
  });
  assert.equal(
    unsupported.answer,
    "I cannot answer that question from the available match data.",
  );
  console.log("PASS moderated chat and grounded answer", answer);
  const ref: Ball = (await call(prefix + "/balls?since=" + (m.seq - 1)))
    .balls[0];
  writeFileSync(
    ".tmp/before.json",
    JSON.stringify({ pick, chat: msg.id, seq: m.seq, time: ref.timestamp }),
  );
  let settled;
  for (let i = 0; i < 56; i++) {
    const history = (await call(prefix + "/predictions", 200, undefined, token))
      .predictions;
    const row = history.find(
      (p: { cycleId: number; innings: number; over: number }) =>
        p.over === pick.over &&
        p.cycleId === pick.cycleId &&
        p.innings === pick.innings,
    );
    if (row?.points != null) {
      settled = row;
      break;
    }
    await wait(1000);
  }
  assert.ok(
    settled,
    "Prediction not settled. Check for an early innings finish.",
  );
  const board = (await call(prefix + "/leaderboard")).leaderboard;
  assert.ok(board.some((r: Rank) => r.userId === user.id && r.played >= 1));
  const latest = await call(prefix);
  assert.ok(latest.balls.some((b: Ball) => b.commentaryStatus === "ai"));
  console.log("PASS leaderboard, settlement and AI commentary", settled, [
    ...events,
  ]);
  for (const type of [
    "ball",
    "commentary",
    "prediction",
    "leaderboard",
    "chat",
  ])
    assert.ok(events.has(type), type);
} finally {
  ws.terminate();
}
