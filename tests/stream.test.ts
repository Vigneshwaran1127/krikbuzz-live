import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { WebSocket } from "ws";
import { Store } from "../server/store.js";
import { streams, congested, waveDelay } from "../server/stream.js";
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
        hub.publish({ type: "match_state", match: db.match() });
        hub.publish({ type: "commentary", seq: delivery.seq });
      }
      return replay;
    };
    const ws = new WebSocket(
      "ws://127.0.0.1:" + addr.port + "/ws?matchId=demo&since=1",
    );
    const seq: number[] = [];
    const order: string[] = [];
    try {
      await new Promise<void>((resolve, reject) => {
        ws.on("error", reject).on("message", (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === "ball") seq.push(msg.seq);
          else
            order.push(
              (msg.synced ? "synced" : msg.type) + " after " + seq.at(-1),
            );
          if (msg.synced) resolve();
        });
      });
      assert.deepEqual(
        seq,
        Array.from({ length: 300 }, (_, i) => i + 2),
      );
      assert.deepEqual(order, [
        "match_state after 301",
        "commentary after 301",
        "synced after 301",
      ]);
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

test("shared-address batches have bounded delay, including at the per-IP limit", () => {
  for (let active = 1; active <= 128; active++) {
    const waits = Array.from({ length: active }, (_, i) =>
      waveDelay(i, active),
    );
    assert.equal(waits[0], 0);
    assert.ok(Math.max(...waits) <= 95);
    if (active <= 3) assert.deepEqual(waits, Array(active).fill(0));
    else assert.ok(waits.at(-1)! > 0);
  }
  assert.equal(waveDelay(49, 50), 49);
});

test(
  "paced sockets preserve all live frames in order through consecutive commits",
  { timeout: 5000 },
  async () => {
    const db = new Store(":memory:", 20),
      server = createServer(),
      hub = streams(server, db);
    const peers: WebSocket[] = [];
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const addr = server.address();
      assert.ok(addr && typeof addr !== "string");
      const received: string[][] = [];
      await Promise.all(
        Array.from({ length: 12 }, async (_, i) => {
          const ws = new WebSocket(
            "ws://127.0.0.1:" + addr.port + "/ws?matchId=demo&since=0",
            { perMessageDeflate: i % 2 === 0 },
          );
          peers.push(ws);
          received[i] = [];
          const [raw] = await once(ws, "message");
          assert.equal(JSON.parse(raw.toString()).synced, true);
          assert.equal(
            ws.extensions.includes("permessage-deflate"),
            i % 2 === 0,
          );
          ws.on("message", (data) => {
            const e = JSON.parse(data.toString());
            received[i].push(e.type + ":" + (e.seq ?? e.match.seq));
          });
        }),
      );
      const done = peers.map(
        (ws) =>
          new Promise<void>((resolve, reject) => {
            ws.on("error", reject);
            ws.on("message", (data) => {
              const e = JSON.parse(data.toString());
              if (e.type === "commentary" && e.seq === 2) resolve();
            });
          }),
      );
      for (let i = 0; i < 2; i++) {
        const { match, delivery } = db.tick(1);
        hub.publish(delivery);
        hub.publish(delivery);
        hub.publish({ type: "match_state", match });
        hub.publish({ type: "commentary", seq: match.seq });
      }
      await Promise.all(done);
      for (const frames of received)
        assert.deepEqual(frames, [
          "ball:1",
          "match_state:1",
          "commentary:1",
          "ball:2",
          "match_state:2",
          "commentary:2",
        ]);
    } finally {
      peers.forEach((ws) => ws.terminate());
      hub.close();
      server.close();
      db.db.close();
    }
  },
);
