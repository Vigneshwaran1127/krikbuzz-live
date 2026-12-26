import { WebSocket } from "ws";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
import { config } from "../server/config.js";
const target = process.argv[2];
const dir = mkdtempSync(join(tmpdir(), "krikbuzz-load-"));
const local = target
  ? undefined
  : createApp(config({ DB_FILE: join(dir, "load.sqlite"), TICK_MS: "2500" }));
const senderLatency: number[] = [],
  apiTime: number[] = [],
  replayLatency: number[] = [],
  errors: string[] = [];
let peak = process.memoryUsage().rss;
const resources = setInterval(() => {
  peak = Math.max(peak, process.memoryUsage().rss);
}, 250);
const windowBalls = process.argv.includes("--extended") ? 7 : 3;
const frameBytes = new Map<string, number>();
const deliveries = new Map<number, number[]>();
const clients = Array.from({ length: 50 }, (_, i) => ({
  i,
  ws: undefined as WebSocket | undefined,
  last: 0,
  seq: [] as number[],
  replay: false,
  synced: false,
  replayed: 0,
}));
const start = performance.now(),
  cpu = process.cpuUsage();
function stats(list: number[]) {
  const sorted = [...list].sort((a, b) => a - b);
  const pct = (q: number) =>
    sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)];
  return {
    n: list.length,
    min: pct(0),
    median: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    max: pct(1),
  };
}
async function until(condition: () => boolean) {
  const end = Date.now() + 25000;
  while (!condition()) {
    if (errors.length || Date.now() > end) throw Error(errors[0] ?? "timeout");
    await wait(15);
  }
}
try {
  if (local) {
    local.server.listen(0, "127.0.0.1");
    await once(local.server, "listening");
    local.start();
  }
  const addr = local?.server.address();
  const url = target
    ? new URL(target).origin
    : "http://127.0.0.1:" + (typeof addr === "object" && addr?.port);
  async function sequence() {
    const before = performance.now(),
      r = await fetch(url + "/api/matches");
    const seq = (await r.json()).find(
      (v: { id: string }) => v.id === "demo",
    ).seq;
    apiTime.push(Number((performance.now() - before).toFixed(2)));
    return seq;
  }
  const calibrate =
    target && process.argv.includes("--clock")
      ? await (await import("./clock.js")).calibrator(url)
      : null;
  if (calibrate) await calibrate();
  const initial = await sequence();
  function connect(c: (typeof clients)[number]) {
    const ws = new WebSocket(
      url.replace(/^http/, "ws") + "/ws?matchId=demo&since=" + c.last,
    );
    c.ws = ws;
    c.synced = false;
    ws.on("error", (e) => errors.push(e.message));
    ws.on("message", (raw) => {
      const event = JSON.parse(raw.toString());
      frameBytes.set(
        event.type,
        (frameBytes.get(event.type) ?? 0) + Buffer.byteLength(raw.toString()),
      );
      if (event.synced) c.synced = true;
      if (event.type !== "ball") return;
      if (event.seq !== c.last + 1)
        errors.push(
          "Client " + c.i + " expected " + (c.last + 1) + " got " + event.seq,
        );
      c.last = event.seq;
      c.seq.push(event.seq);
      if (c.replay && !c.synced) {
        c.replayed++;
        replayLatency.push(Date.now() - event.timestamp);
      } else if (c.synced) {
        const ms = Date.now() - event.timestamp;
        senderLatency.push(ms);
        const group = deliveries.get(c.last) ?? [];
        group.push(ms);
        deliveries.set(c.last, group);
      }
    });
  }
  clients.forEach((c) => {
    c.last = initial;
    connect(c);
  });
  await until(() => clients.every((c) => c.synced));
  const from = await sequence();
  await until(() => clients.every((c) => c.last >= from + windowBalls));
  const subset = clients.slice(0, 10);
  await Promise.all(
    subset.map(async (c) => {
      const closed = once(c.ws!, "close");
      c.ws!.close();
      await closed;
      c.replay = true;
    }),
  );
  const dropped = await sequence();
  for (let i = 0; i < 10; i++) await sequence();
  await until(() => clients[49].last >= dropped + 3);
  subset.forEach(connect);
  await until(() => subset.every((c) => c.synced));
  const back = await sequence();
  await until(() => clients.every((c) => c.last >= back + windowBalls));
  const finish = await sequence();
  await until(() => clients.every((c) => c.last >= finish));
  for (const c of clients)
    assert.deepEqual(
      c.seq.slice(0, finish - initial),
      Array.from({ length: finish - initial }, (_, i) => initial + i + 1),
    );
  assert.ok(subset.every((c) => c.replayed >= 3));
  assert.deepEqual(errors, []);
  clients.forEach((c) => c.ws?.terminate());
  const clock = await calibrate?.();
  const offset = clock?.offset ?? 0;
  const full = [...deliveries.values()]
    .filter((g) => g.length === 50)
    .flat()
    .map((ms) => ms + offset);
  assert.ok(full.length >= windowBalls * 2 * 50);
  const spent = process.cpuUsage(cpu);
  console.log(
    JSON.stringify(
      {
        url,
        clients: 50,
        reconnected: 10,
        initial,
        finish,
        missing: 0,
        duplicates: 0,
        outOfOrder: 0,
        clock,
        rawLiveMs: clock ? stats(senderLatency) : undefined,
        liveMs: stats(senderLatency.map((ms) => ms + offset)),
        fullCohortMs: stats(full),
        frameBytes: Object.fromEntries(frameBytes),
        perBall: process.argv.includes("--detail")
          ? [...deliveries].map(([seq, g]) =>
              [
                seq,
                g.length,
                ...[Math.min(...g), Math.max(...g)].map(
                  (value) => value + offset,
                ),
                g.filter((value) => value + offset >= 1000).length,
              ].join("/"),
            )
          : undefined,
        atLeastOneSecond: senderLatency.filter((ms) => ms + offset >= 1000)
          .length,
        maxUpperBoundMs: clock
          ? Math.max(...senderLatency) + clock.upper
          : undefined,
        replayedAgeMs: stats(replayLatency.map((ms) => ms + offset)),
        matchesMs: stats(apiTime),
        resourceScope: target ? "test client only" : "server and test client",
        combinedPeakMiB: +(peak / 1048576).toFixed(1),
        combinedCpuPercentOfOneCore: +(
          (spent.user + spent.system) /
          10 /
          (performance.now() - start)
        ).toFixed(1),
      },
      null,
      2,
    ),
  );
} finally {
  clearInterval(resources);
  clients.forEach((c) => c.ws?.terminate());
  if (local) await local.close();
  rmSync(dir, { recursive: true, force: true });
}
