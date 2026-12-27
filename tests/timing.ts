import assert from "node:assert/strict";

export type Probe = { sent: bigint; child: bigint; received: bigint };

// If the parent and child read the same monotonic counter, every child
// observation must lie between the request and response on the parent.
// The possible child-minus-parent offset is bounded by the intersection.
export function checkClock(samples: Probe[]) {
  assert.ok(samples.length > 0, "Missing monotonic clock probes");
  let lower = -Infinity,
    upper = Infinity;
  let last: bigint | undefined;
  for (const { sent, child, received } of samples) {
    assert.ok(last === undefined || last <= sent, "Non-monotonic probe order");
    assert.ok(
      sent <= child && child <= received,
      "Incompatible monotonic clocks. Discard run.",
    );
    last = received;
    lower = Math.max(lower, Number(child - received) / 1e6);
    upper = Math.min(upper, Number(child - sent) / 1e6);
  }
  assert.ok(
    upper - lower <= 1,
    "Monotonic clock comparison too imprecise. Discard run.",
  );
  return { samples: samples.length, lowerMs: lower, upperMs: upper };
}

export function elapsedMs(start: bigint, end: bigint) {
  assert.ok(end >= start, "Negative monotonic elapsed time. Discard run.");
  return Number(end - start) / 1e6;
}

export type Receipt = {
  seq: number;
  received: bigint;
  wallMs: number;
  replay: boolean;
};
export function localLatency(starts: Map<number, bigint>, receipt: Receipt) {
  const start = starts.get(receipt.seq);
  assert.ok(
    start !== undefined,
    "Missing monotonic marker for seq " + receipt.seq,
  );
  return elapsedMs(start, receipt.received);
}

export function checkLive(samples: number[], upperMs: number) {
  assert.ok(
    samples.length > 0 &&
      upperMs >= 0 &&
      samples.every((ms) => ms >= 0 && ms + upperMs < 1000),
    "Live latency or uncertainty bound outside [0,1000) ms",
  );
}

export function checkCalibratedLive(
  raw: number[],
  clock: { offset: number; upper: number },
) {
  checkLive(
    raw.map((ms) => ms + clock.offset),
    clock.upper - clock.offset,
  );
}
