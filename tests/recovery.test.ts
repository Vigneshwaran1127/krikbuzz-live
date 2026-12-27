import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import request from "supertest";
import { createApp } from "../server/app.js";
import { config } from "../server/config.js";
import { randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";

test("rotating an admin reserves the account and never accepts the previous password during startup", async () => {
  const dir = mkdtempSync(join(tmpdir(), "krik-admin-"));
  const email = "staff@example.org";
  const password = () => randomBytes(20).toString("hex") + "Z9";
  const old = password(),
    fresh = password();
  const boot = (secret: string) =>
    createApp(
      config({
        NODE_ENV: "test",
        DB_FILE: join(dir, "test.sqlite"),
        ADMIN_EMAIL: email,
        ADMIN_PASSWORD: secret,
      }),
    );
  let s = boot(old);
  const login = (password: string) =>
    request(s.app).post("/api/auth/login").send({ email, password });
  try {
    await login(old).expect(200);
    await s.close();
    s = boot(fresh);
    await Promise.all([
      login(old).expect(401),
      login(fresh).expect(200),
      request(s.app)
        .post("/api/auth/signup")
        .send({ email, name: "Fan", password: old })
        .expect(409),
    ]);
  } finally {
    await s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("persistent auth, moderated chat and pending commentary survive a restart and replay", async () => {
  const dir = mkdtempSync(join(tmpdir(), "krik-recovery-"));
  const c = config({
    DB_FILE: join(dir, "db.sqlite"),
    NODE_ENV: "test",
    OVERS: "1",
    AI_RETRIES: "0",
  });
  const provider = {
    async generate(prompt: string) {
      if (prompt.startsWith("Classify"))
        return { allowed: true, reason: "safe" };
      if (prompt.startsWith("Select")) return { indices: [0, 2, 3] };
      throw Error("Unexpected request");
    },
  };
  let service = createApp(c, provider);
  try {
    const api = request(service.app);
    const { body } = await api
      .post("/api/auth/signup")
      .send({
        name: "Fan",
        email: "fan@example.org",
        password: randomBytes(16).toString("hex") + "A1",
      })
      .expect(201);
    const auth = "Bearer " + body.token;
    await api
      .post("/api/matches/demo/chat")
      .set("Authorization", auth)
      .send({ text: "Good play" })
      .expect(201);
    for (let i = 0; i < 6; i++) service.db.tick(4);
    await service.close();
    service = createApp(c, provider);
    assert.equal(service.db.chat()[0].text, "Good play");
    await request(service.app)
      .get("/api/me")
      .set("Authorization", auth)
      .expect(200);
    service.ai.pump();
    assert.equal(service.db.balls(0, 1)[0].commentaryStatus, "pending");
    for (let i = 0; i < 200 && service.ops.metrics().pending; i++)
      await wait(25);
    assert.ok(service.db.balls(0, 6).every((b) => b.commentaryStatus === "ai"));
    assert.equal(service.db.summaries()[0].highlights.length, 3);
    service.server.listen(0, "127.0.0.1");
    await once(service.server, "listening");
    const addr = service.server.address();
    assert.ok(addr && typeof addr !== "string");
    const url = "ws://127.0.0.1:" + addr.port + "/ws?matchId=demo&since=";
    const bad = new WebSocket(url + "-1");
    const [error] = await once(bad, "error");
    assert.match(error.message, /400/);
    const socket = new WebSocket(url + "4"),
      seq: number[] = [];
    await new Promise<void>((resolve, reject) => {
      socket.on("error", reject);
      socket.on("message", (raw) => {
        const message = JSON.parse(raw.toString());
        if (message.type === "ball") seq.push(message.seq);
        if (message.synced) service.tick(4);
        if (message.seq === 7 && message.type === "ball") resolve();
      });
    });
    assert.deepEqual(seq, [5, 6, 7]);
    socket.terminate();
  } finally {
    await service.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("production origin, headers, request limits and invalid credentials are enforced", async (t) => {
  const c = config({
    NODE_ENV: "test",
    DB_FILE: ":memory:",
    PUBLIC_ORIGIN: "https://example.org",
  });
  const service = createApp(c);
  t.after(() => service.close());
  const api = request(service.app);
  await api
    .get("/api/health")
    .set("Origin", "https://example.invalid")
    .expect(403);
  await api
    .get("/api/health")
    .expect("X-Content-Type-Options", "nosniff")
    .expect("Content-Security-Policy", /default-src 'self'/);
  await api
    .post("/api/matches/demo/ask")
    .send({ question: "q".repeat(9000) })
    .expect(413);
  for (let i = 0; i < 15; i++)
    await api
      .post("/api/auth/login")
      .send({ email: "bad", password: "invalid" })
      .expect(400);
  await api.post("/api/auth/login").send({}).expect(429);
  assert.throws(() => config({ NODE_ENV: "production", DB_FILE: ":memory:" }));
});
test("commentary provider can stall while delivery and statistics progress", async (t) => {
  let release!: (lines: string[][]) => void;
  const pending = new Promise<string[][]>((resolve) => {
    release = resolve;
  });
  const service = createApp(
    config({ NODE_ENV: "test", DB_FILE: ":memory:" }),
    undefined,
    {
      generate: () => pending,
      close() {},
    },
  );
  t.after(() => service.close());
  const b = service.tick(4);
  assert.equal(b.commentaryStatus, "pending");
  assert.equal(service.tick(1).seq, 2);
  assert.equal(service.db.match().cards[0].runs, 5);
  release([["BAT adds four runs off BOWL."]]);
  await wait(10);
  assert.equal(service.db.balls(0, 1)[0].commentaryStatus, "ai");
});
