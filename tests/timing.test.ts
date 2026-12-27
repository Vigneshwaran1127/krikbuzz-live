import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkCalibratedLive,
  checkClock,
  checkLive,
  localLatency,
} from "./timing.js";
import { calibrator } from "./clock.js";

test("wall-clock skew cannot alter a local receipt, absent or negative monotonic times fail", () => {
  const starts = new Map([[27, 10_000_000n]]);
  const receipt = { seq: 27, received: 12_125_000n, wallMs: -5, replay: false };
  assert.equal(localLatency(starts, receipt), 2.125);
  assert.equal(localLatency(starts, { ...receipt, wallMs: 18000 }), 2.125);
  assert.equal(receipt.wallMs, -5);
  assert.throws(
    () => localLatency(starts, { ...receipt, received: 9_999_999n }),
    /Negative monotonic/,
  );
  assert.throws(() => localLatency(new Map(), receipt), /Missing monotonic/);
});

test("cross-process probes reject skew in either direction, clock jumps and loose bounds", () => {
  const first = { sent: 1_000_000n, child: 1_010_000n, received: 1_030_000n };
  const last = { sent: 2_000_000n, child: 2_030_000n, received: 2_040_000n };
  assert.deepEqual(checkClock([first, last]), {
    samples: 2,
    lowerMs: -0.01,
    upperMs: 0.01,
  });
  for (const child of [last.sent - 1n, last.received + 1n]) {
    assert.throws(
      () => checkClock([first, { ...last, child }]),
      /Incompatible/,
    );
  }
  assert.throws(() => checkClock([last, first]), /order/);
  assert.throws(
    () => checkClock([{ ...first, received: 2_000_001n }]),
    /imprecise/,
  );
  assert.throws(() => checkClock([]), /Missing/);
});

test("one second remains a strict live limit including uncertainty", () => {
  checkLive([0, 999.89], 0.1);
  for (const samples of [[-0.001], [1000], [1, 999.9], [], [NaN]])
    assert.throws(() => checkLive(samples, 0.1));
  assert.throws(() => checkLive([1000], 0));
});

test("public clock calibration retains the origin guard, six probes per pass and drift rejection", async (t) => {
  // Run the real public calibrator in this isolated test process with a
  // synthetic configuration and local doubles. No actual credentials or I/O to a host.
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "krik-clock-"));
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
  const origin = "https://clock.example.invalid";
  writeFileSync(".env.production", "PUBLIC_ORIGIN=" + origin);
  let now = 100000,
    skew = 18500,
    recorded = 0;
  t.mock.method(Date, "now", () => now);
  const fetchMock = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(options.redirect, "error");
      assert.ok(url.startsWith(origin + "/api/"));
      if (url.endsWith("/login")) return Response.json({ token: "fixture" });
      if (url.endsWith("/admin")) {
        recorded = now + skew + 2;
        now += 4;
        return Response.json({ seq: 1, ageMs: 30 });
      }
      return Response.json({ balls: [{ seq: 1, timestamp: recorded - 30 }] });
    },
  );
  await assert.rejects(
    calibrator("https://elsewhere.invalid"),
    /configured HTTPS/,
  );
  assert.equal(fetchMock.mock.callCount(), 0);
  const sample = await calibrator(origin);
  for (const samples of [6, 12]) {
    const clock = await sample();
    assert.deepEqual(clock, {
      samples,
      lower: 18498,
      upper: 18502,
      offset: 18500,
    });
    // Even with a sub-second midpoint the upper endpoint is binding.
    checkCalibratedLive([-17503], clock);
    assert.throws(() => checkCalibratedLive([-17502], clock));
  }
  assert.equal(fetchMock.mock.callCount(), 25);
  skew += 1000;
  await assert.rejects(sample(), /Inconsistent clocks/);
});
