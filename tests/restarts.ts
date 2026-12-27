import { fork, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { checkClock, elapsedMs, type Probe } from "./timing.js";

type ProbeReply = { id: number; instant: bigint; starts?: Map<number, bigint> };

export function restarts(dir: string, tickMs?: string) {
  const starts = new Map<number, bigint>();
  const clocks: {
    before: ReturnType<typeof checkClock>;
    after: ReturnType<typeof checkClock>;
  }[] = [];
  let before: ReturnType<typeof checkClock> | undefined;
  let serial = 0;
  async function probe(collect: boolean) {
    const proc = child;
    assert.ok(proc?.connected);
    const samples: Probe[] = [];
    for (let i = 0; i < 8; i++) {
      const id = ++serial;
      const reply: Promise<unknown[]> = once(proc, "message", {
        signal: AbortSignal.timeout(3000),
      });
      const sent = process.hrtime.bigint();
      proc.send({ type: "probe", id, collect: collect && i === 7 });
      const [message] = (await reply) as [ProbeReply];
      const received = process.hrtime.bigint();
      assert.equal(message.id, id, "Mismatched probe response");
      samples.push({ sent, child: message.instant, received });
      if (collect && i === 7) {
        assert.ok(message.starts instanceof Map);
        for (const [seq, time] of message.starts) {
          assert.ok(
            !starts.has(seq) && typeof time === "bigint",
            "Invalid monotonic marker",
          );
          starts.set(seq, time);
        }
      }
    }
    return checkClock(samples);
  }
  // Call after the final measured receipt of each process, before stopping it.
  async function verify() {
    assert.ok(before);
    clocks.push({ before, after: await probe(true) });
    before = undefined;
  }
  let child: ChildProcess | undefined,
    port = 0;
  async function launch() {
    const proc = fork(
      "tests/restart-child.mjs",
      [join(dir, "load.sqlite"), String(port)],
      {
        serialization: "advanced",
        execArgv: [],
        env: {
          TICK_MS: tickMs,
          TEMP: process.env.TEMP,
          TMP: process.env.TMP,
          TMPDIR: process.env.TMPDIR,
          SystemRoot: process.env.SystemRoot,
        },
      },
    );
    child = proc;
    const [msg] = await Promise.race([
      once(proc, "message", { signal: AbortSignal.timeout(10000) }),
      once(proc, "exit").then(() => {
        throw Error("Restart fixture failed to start");
      }),
    ]);
    before = await probe(false);
    port = msg.port;
    assert.equal(msg.tickMs, 1800, "Rebuild or check the compiled cadence");
    return {
      url: "http://127.0.0.1:" + port,
      listening: msg.listening as bigint,
    };
  }
  async function stop(crash = false) {
    const proc = child;
    if (!proc || proc.exitCode !== null || proc.signalCode)
      return process.hrtime.bigint();
    const exited = once(proc, "exit", { signal: AbortSignal.timeout(10000) });
    let down = 0n;
    proc.once("message", (msg) => {
      down = (msg as { down: bigint }).down;
    });
    if (crash) proc.kill("SIGKILL");
    else proc.send("stop");
    const [code] = await exited;
    const observed = process.hrtime.bigint();
    child = undefined;
    if (!crash) {
      assert.equal(code, 0, "Graceful restart child failed");
      assert.ok(down > 0, "Missing listener close timestamp");
    }
    return down || observed;
  }
  async function cycle(crash: boolean, delay: number) {
    const requested = process.hrtime.bigint();
    const down = await stop(crash);
    await wait(delay);
    const { listening } = await launch();
    assert.ok(requested <= down && listening >= down);
    return {
      crash,
      delay,
      requested,
      down,
      listening,
      unavailableMs: elapsedMs(down, listening),
      requestToListenMs: elapsedMs(requested, listening),
    };
  }
  return { launch, cycle, stop, verify, starts, clocks };
}
