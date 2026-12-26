import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { WebSocket } from "ws";
import request from "supertest";
import { config } from "../server/config.js";
import { createApp } from "../server/app.js";

test("the public web root excludes all operational files and the database", async (t) => {
  for (const path of ["public/cache.sqlite", "dist/db/data.sqlite"])
    assert.throws(() => config({ DB_FILE: path }));
  const s = createApp(config({ NODE_ENV: "test", DB_FILE: ":memory:" }));
  t.after(() => s.close());
  const api = request(s.app);
  for (const path of [
    "/.env",
    "/.env.production",
    "/data/krikbuzz.sqlite",
    "/data/backups/latest.sqlite",
    "/.git/config",
    "/server/main.ts",
    "/assets/code.js.map",
  ]) {
    await api.get(path).expect(404);
  }
  const r = await api.get("/api/matches/demo").expect(200);
  assert.doesNotMatch(r.text, /password|JWT_SECRET|ADMIN_EMAIL|GEMINI_API_KEY/);
  assert.match(r.headers["content-security-policy"], /frame-ancestors 'none'/);
  await api
    .post("/api/auth/signup")
    .send({
      email: "team@example.org",
      password: randomBytes(16).toString("hex") + "A1",
      name: "<b>fan</b>",
    })
    .expect(400);
  await api
    .post("/api/matches/demo/ask")
    .send({ question: { value: "score" } })
    .expect(400);
  await api
    .post("/api/matches/demo/ask")
    .send({ question: "?".repeat(8500) })
    .expect(413);
});
test(
  "socket rejects mismatched origins, duplicate cursors and incoming application data",
  { timeout: 8000 },
  async (t) => {
    const origin = "https://example.org";
    const s = createApp(
      config({ NODE_ENV: "test", DB_FILE: ":memory:", PUBLIC_ORIGIN: origin }),
    );
    t.after(() => s.close());
    s.server.listen(0, "127.0.0.1");
    await once(s.server, "listening");
    const addr = s.server.address();
    assert.ok(addr && typeof addr !== "string");
    const url = "ws://127.0.0.1:" + addr.port + "/ws?matchId=demo&since=0";
    for (const sock of [
      () => new WebSocket(url, { origin: "https://other.example.org" }),
      () => new WebSocket(url + "&since=0", { origin }),
    ]) {
      const [e] = await once(sock(), "error");
      assert.match(e.message, /400/);
    }
    const socket = new WebSocket(url, { origin });
    await once(socket, "open");
    socket.send("no inbound chat");
    const [code] = await once(socket, "close");
    assert.equal(code, 1008);
    assert.equal(s.db.chat().length, 0);
  },
);
test("online backup preserves consistent state and replay while the simulator remains writable", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "krik-backup-"));
  const s = createApp(
    config({ NODE_ENV: "test", DB_FILE: join(dir, "demo.sqlite") }),
  );
  t.after(async () => {
    await s.close();
    rmSync(dir, { recursive: true, force: true });
  });
  s.db.tick(4);
  await s.ops.save();
  s.db.tick(1);
  await Promise.all([s.ops.save(), s.ops.save()]);
  s.db.tick("Wd");
  const snapshot = new DatabaseSync(join(dir, "backups", "latest.sqlite"), {
    readOnly: true,
  });
  try {
    assert.equal(
      snapshot.prepare("PRAGMA quick_check").get()?.quick_check,
      "ok",
    );
    assert.equal(
      snapshot
        .prepare("SELECT json_extract(state,'$.seq') AS n FROM matches")
        .get()?.n,
      2,
    );
    assert.equal(
      snapshot.prepare("SELECT max(seq) AS n FROM balls").get()?.n,
      2,
    );
    assert.equal(s.db.match().seq, 3);
    assert.ok(s.ops.metrics().storage?.backupAt);
  } finally {
    snapshot.close();
  }
});
