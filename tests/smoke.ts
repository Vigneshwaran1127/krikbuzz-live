import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { once } from "node:events";
const origin = new URL(process.argv[2] ?? "http://localhost:3000").origin;
const get = async (path: string) => {
  const response = await fetch(origin + path, {
    signal: AbortSignal.timeout(8000),
  });
  assert.equal(response.status, 200, path);
  return response.json();
};
const page = await fetch(origin);
assert.ok(page.ok);
assert.match(await page.text(), /Krikbuzz Live/);
assert.deepEqual(await get("/api/health"), { status: "ok" });
const demo = (await get("/api/matches")).find(
  (row: { id: string }) => row.id === "demo",
);
assert.ok(demo);
const start = demo.seq;
const socket = new WebSocket(
  origin.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + start,
);
try {
  const deadline = AbortSignal.timeout(15000);
  let cursor = start,
    previous = 0;
  while (cursor < start + 3) {
    const [raw] = await once(socket, "message", { signal: deadline });
    const message = JSON.parse(raw.toString());
    if (message.type !== "ball") continue;
    assert.equal(message.seq, ++cursor);
    if (previous)
      assert.ok(
        message.timestamp - previous <= 3000,
        "Delivery interval exceeds 3 s",
      );
    previous = message.timestamp;
  }
  const replay = await get("/api/matches/demo/balls?since=" + start);
  assert.deepEqual(
    replay.balls.slice(0, 3).map((b: { seq: number }) => b.seq),
    [start + 1, start + 2, start + 3],
  );
  console.log(
    "Homepage, health, discovery, cadence, socket and replay passed",
    origin,
    start,
    cursor,
  );
} finally {
  socket.terminate();
}
