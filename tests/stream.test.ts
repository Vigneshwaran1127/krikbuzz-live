import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { WebSocket } from "ws";
import { Store } from "../server/store.js";
import { streams, congested } from "../server/stream.js";
test(
  "replay pages and overlapping live events are delivered exactly once",
  { timeout: 10000 },
  async () => {
    const db = new Store(":memory:", 1),
      server = createServer(),
      hub = streams(server, db);
    for (let i = 0; i < 300; i++) db.tick(1);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const addr = server.address();
    assert.ok(addr && typeof addr !== "string");
    const page = db.balls.bind(db);
    let race = false;
    db.balls = (...args) => {
      const replay = page(...args);
      if (!race) {
        race = true;
        const { delivery } = db.tick("Wd");
        hub.publish(delivery);
        hub.publish(delivery);
      }
      return replay;
    };
    const ws = new WebSocket(
      "ws://127.0.0.1:" + addr.port + "/ws?matchId=demo&since=1",
    );
    const seq: number[] = [];
    try {
      await new Promise<void>((resolve, reject) => {
        ws.on("error", reject).on("message", (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === "ball") seq.push(msg.seq);
          if (msg.synced) resolve();
        });
      });
      assert.deepEqual(
        seq,
        Array.from({ length: 300 }, (_, i) => i + 2),
      );
    } finally {
      ws.terminate();
      hub.close();
      server.close();
      db.db.close();
    }
  },
);
test("slow client threshold caps queued bytes", () => {
  assert.equal(congested(8000), false);
  assert.equal(congested(1048577), true);
});
