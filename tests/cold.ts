import { WebSocket } from "ws";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { restarts } from "./restarts.js";
import { elapsedMs } from "./timing.js";
import { validLine } from "../server/ai.js";
import { checkClaim } from "./grounding.js";
import type { Ball } from "../shared/game.js";

async function cold() {
  const dir = mkdtempSync(join(tmpdir(), "krikbuzz-load-"));
  const server = restarts(dir);
  let ws: WebSocket | undefined;
  try {
    const start = process.hrtime.bigint();
    const { url, listening } = await server.launch();
    // The service immediately ticks with no clients. Replay from zero so a
    // very fast generation may already be final in the first ball itself.
    let ball: Ball | undefined,
      received = 0n;
    ws = new WebSocket(url.replace(/^http/, "ws") + "/ws?matchId=demo&since=0");
    const final = await new Promise<{
      text: string;
      source: string;
      status: string;
      time: bigint;
    }>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("No final commentary")),
        9000,
      );
      ws!.once("error", reject);
      ws!.on("message", (raw) => {
        const e = JSON.parse(raw.toString());
        if (e.seq !== 1) return;
        if (e.type === "ball") {
          ball = e;
          received = process.hrtime.bigint();
        }
        if (
          e.type === "commentary" ||
          (e.type === "ball" && e.commentaryStatus !== "pending")
        ) {
          clearTimeout(timeout);
          resolve({
            text: e.commentary,
            source: e.commentarySource,
            status: e.commentaryStatus,
            time: process.hrtime.bigint(),
          });
        }
      });
    });
    assert.ok(ball && received <= final.time);
    await server.verify();
    const began = server.starts.get(1)!;
    const b: Ball = ball;
    const replay = await (
      await fetch(url + "/api/matches/demo/balls?since=0")
    ).json();
    const stored: Ball = replay.balls[0];
    assert.equal(stored.seq, 1);
    assert.equal(stored.commentary, final.text);
    assert.equal(stored.commentaryStatus, final.status);
    assert.equal(stored.commentarySource, final.source);
    if (final.status === "ai") {
      checkClaim(stored);
      assert.equal(final.source, "local-neural");
      assert.ok(
        validLine(
          b.outcome,
          final.text.replace(b.batsman, "BAT").replace(b.bowler, "BOWL"),
        ),
      );
    }
    return {
      outcome: b.outcome,
      firstStatus: b.commentaryStatus,
      finalStatus: final.status,
      source: final.source,
      clock: server.clocks[0],
      spawnToListenMs: elapsedMs(start, listening),
      ballToReceiptMs: elapsedMs(began, received),
      ballToLineMs: elapsedMs(began, final.time),
      spawnToLineMs: elapsedMs(start, final.time),
    };
  } finally {
    ws?.terminate();
    await server.stop();
    rmSync(dir, { recursive: true, force: true });
  }
}
const runs = [];
for (let i = 0; i < 5; i++) runs.push(await cold());
console.log(JSON.stringify(runs, null, 2));
assert.ok(runs.every((run) => run.finalStatus === "ai"));
