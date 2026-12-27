import { WebSocket } from "ws";
import { once } from "node:events";
import { request } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { parse } from "dotenv";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { createApp } from "../server/app.js";
import { config } from "../server/config.js";
import { restarts } from "./restarts.js";
import { checkClaim } from "./grounding.js";
import {
  checkCalibratedLive,
  checkLive,
  elapsedMs,
  localLatency,
  type Receipt,
} from "./timing.js";
import type { Ball } from "../shared/game.js";
const target = process.argv[2]?.startsWith("--") ? undefined : process.argv[2];
const restarting = process.argv.includes("--restarts");
const development = process.argv.includes("--dev-cadence");
assert.ok(!target || (!restarting && !development));
const tickMs = development ? parse(readFileSync(".env")).TICK_MS : undefined;
if (development)
  assert.ok(
    tickMs === "1800",
    "Development cadence must explicitly select 1800 ms",
  );
const dir = mkdtempSync(join(tmpdir(), "krikbuzz-load-"));
const child = restarting ? restarts(dir, tickMs) : undefined;
const local =
  target || child
    ? undefined
    : createApp(config({ DB_FILE: join(dir, "load.sqlite"), TICK_MS: tickMs }));
const starts = child?.starts ?? new Map<number, bigint>();
if (local) {
  assert.equal(local.ops.metrics().tickMs, 1800);
  const tick = local.db.tick.bind(local.db);
  local.db.tick = (outcome) => {
    const before = process.hrtime.bigint();
    const result = tick(outcome);
    starts.set(result.delivery.seq, before);
    return result;
  };
}
const receipts: Receipt[] = [];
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
const created = new Map<number, number>();
const outages: {
  slowRequest: boolean;
  seq: number;
  wallGapMs: number;
  unavailableMs: number;
  requestToListenMs: number;
  ageAtStopMs: number;
  crash: boolean;
  delay: number;
  replayToSyncMs: number;
}[] = [];
const reconnectMs: number[] = [];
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
async function until(condition: () => boolean | Promise<boolean>) {
  const end = performance.now() + 25000;
  while (!(await condition())) {
    if (errors.length || performance.now() > end)
      throw Error(errors[0] ?? "timeout");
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
  const url = child
    ? (await child.launch()).url
    : target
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
    const began = performance.now();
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
      if (event.synced) {
        if (c.synced || event.match.seq !== c.last)
          errors.push("Invalid replay barrier");
        if (c.replay) reconnectMs.push(Math.round(performance.now() - began));
        c.synced = true;
      }
      if (event.type === "commentary" && event.seq > c.last)
        errors.push("Commentary before delivery");
      if (event.type !== "ball") return;
      if (created.has(event.seq) && created.get(event.seq) !== event.timestamp)
        errors.push("Timestamp mismatch");
      created.set(event.seq, event.timestamp);
      if (event.seq !== c.last + 1)
        errors.push(
          "Client " + c.i + " expected " + (c.last + 1) + " got " + event.seq,
        );
      c.last = event.seq;
      c.seq.push(event.seq);
      if (!c.synced && !c.replay) return;
      if (!c.synced) c.replayed++;
      receipts.push({
        seq: c.last,
        received: process.hrtime.bigint(),
        wallMs: Date.now() - event.timestamp,
        replay: !c.synced,
      });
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
  if (child) {
    for (const [age, delay, crash] of [
      [700, 0, false],
      [1650, 0, false],
      [1500, 150, true],
      [500, 3200, false],
    ] as const) {
      const prev = clients[0].last;
      assert.ok(clients.every((c) => c.last === prev));
      await child.verify();
      const stamp = starts.get(prev)!;
      // Hold a real partial body across the early stop. The server must
      // release its ledger even if that client never finishes writing.
      const slow =
        age === 700
          ? request(url + "/api/matches/demo/ask", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
            })
          : undefined;
      slow?.on("error", () => {}).write("{");
      await wait(Math.max(0, age - elapsedMs(stamp, process.hrtime.bigint())));
      if (slow) assert.ok(slow.socket && !slow.destroyed);
      const outage = await child
        .cycle(crash, delay)
        .finally(() => slow?.destroy());
      await until(() =>
        clients.every((c) => c.ws?.readyState === WebSocket.CLOSED),
      );
      // Keep the clients disconnected until a new committed delivery must replay.
      await until(async () => (await sequence()) > prev);
      const began = performance.now();
      clients.forEach((c) => {
        c.replay = true;
        connect(c);
      });
      await until(() => clients.every((c) => c.synced));
      assert.ok(clients.every((c) => c.last === prev + 1));
      outages.push({
        slowRequest: !!slow,
        seq: prev + 1,
        wallGapMs: created.get(prev + 1)! - created.get(prev)!,
        ageAtStopMs: elapsedMs(stamp, outage.requested),
        unavailableMs: outage.unavailableMs,
        requestToListenMs: outage.requestToListenMs,
        delay,
        crash,
        replayToSyncMs: performance.now() - began,
      });
      await until(() => clients.every((c) => c.last >= prev + 2));
    }
  }
  const finish = await sequence();
  await until(() => clients.every((c) => c.last >= finish));
  for (const c of clients)
    assert.deepEqual(
      c.seq.slice(0, finish - initial),
      Array.from({ length: finish - initial }, (_, i) => initial + i + 1),
    );
  assert.ok(subset.every((c) => c.replayed >= 3));
  let verifiedLines: number | undefined;
  if (!target) {
    // Cross-check the actual durable ledger, including the opening delivery
    // and any jobs that were pending when a process exited.
    await until(async () => {
      const result = await fetch(url + "/api/matches/demo/balls?since=0");
      assert.equal(result.status, 200);
      const rows: Ball[] = (await result.json()).balls.slice(0, finish);
      assert.equal(rows.length, finish);
      if (rows.some((b) => b.commentaryStatus === "pending")) return false;
      rows.forEach((b, i) => {
        assert.equal(b.seq, i + 1);
        if (b.seq > initial) assert.equal(created.get(b.seq), b.timestamp);
        else created.set(b.seq, b.timestamp);
        checkClaim(b);
      });
      verifiedLines = rows.length;
      return true;
    });
  }
  assert.deepEqual(errors, []);
  clients.forEach((c) => c.ws?.terminate());
  await child?.verify();
  const cycles = outages.map((o) => ({
    ...o,
    gapMs: elapsedMs(starts.get(o.seq - 1)!, starts.get(o.seq)!),
  }));
  const clock = await calibrate?.();
  const offset = clock?.offset ?? 0;
  const rawWall: number[] = [];
  for (const receipt of receipts) {
    const ms = target ? receipt.wallMs : localLatency(starts, receipt);
    if (receipt.replay) {
      replayLatency.push(ms);
      continue;
    }
    rawWall.push(receipt.wallMs);
    senderLatency.push(ms);
    const group = deliveries.get(receipt.seq) ?? [];
    group.push(ms);
    deliveries.set(receipt.seq, group);
  }
  const upperMs = Math.max(
    0,
    ...(child?.clocks ?? []).flatMap((c) => [
      c.before.upperMs,
      c.after.upperMs,
    ]),
  );
  const full = [...deliveries.values()]
    .filter((g) => g.length === 50)
    .flat()
    .map((ms) => ms + offset);
  assert.ok(full.length >= windowBalls * 2 * 50);
  const spent = process.cpuUsage(cpu);
  const normal = [...created].filter(
    ([seq]) => created.has(seq - 1) && !cycles.some((c) => c.seq === seq),
  );
  const wallGaps = normal.map(([seq, time]) => time - created.get(seq - 1)!);
  const gaps = target
    ? wallGaps
    : normal.map(([seq]) => elapsedMs(starts.get(seq - 1)!, starts.get(seq)!));
  console.log(
    JSON.stringify(
      {
        url,
        clients: 50,
        reconnected: child ? 50 : 10,
        reconnectToSyncMs: stats(reconnectMs),
        normalGapMs: stats(gaps),
        localTiming: target
          ? undefined
          : {
              source: "process.hrtime.bigint",
              cadence: development ? "development .env" : "default",
              tickMs: 1800,
              probes: child?.clocks,
              upperMs,
              rawWallLiveMs: stats(rawWall),
              negativeWallReadings: rawWall.filter((ms) => ms < 0).length,
              wallGapMs: stats(wallGaps),
            },
        verifiedLines,
        restarts: cycles,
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
          : target
            ? undefined
            : Math.max(...senderLatency) + upperMs,
        replayedAgeMs: stats(replayLatency.map((ms) => ms + offset)),
        matchesMs: stats(apiTime),
        resourceScope:
          target || child ? "test client only" : "server and test client",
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
  if (target && clock) checkCalibratedLive(senderLatency, clock);
  assert.ok(
    [...gaps, ...wallGaps].every((ms) => ms > 0 && ms <= 3000),
    "Normal gap outside (0,3000] ms",
  );
  if (!target) {
    checkLive(senderLatency, upperMs);
    assert.ok(
      cycles.every((c) =>
        [c.gapMs, c.wallGapMs].every((ms) =>
          c.delay >= 3000 ? ms > 3000 : ms > 0 && ms <= 3000,
        ),
      ),
      "Unexpected restart timing",
    );
    assert.equal(replayLatency.length, 30 + cycles.length * 50);
  }
} finally {
  clearInterval(resources);
  clients.forEach((c) => c.ws?.terminate());
  if (local) await local.close();
  if (child) await child.stop();
  rmSync(dir, { recursive: true, force: true });
}
