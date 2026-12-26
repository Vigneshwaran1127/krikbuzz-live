// Owner-only opt-in. Compare service time with the client's local send/receive interval.
// A stable offset must lie in the intersection of the intervals for every sample.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
export async function calibrator(origin: string) {
  const env = parse(readFileSync(".env.production"));
  assert.ok(
    origin === env.PUBLIC_ORIGIN && origin.startsWith("https://"),
    "Only calibrate on the configured HTTPS deployment",
  );
  async function read(path: string, init?: RequestInit) {
    const response = await fetch(origin + "/api/" + path, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("Clock sample failed " + response.status);
    return response.json();
  }
  const { token } = await read("auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    }),
  });
  let lower = -Infinity,
    upper = Infinity,
    n = 0;
  return async () => {
    for (let i = 0; i < 6; i++) {
      const start = Date.now();
      const s = await read("matches/demo/admin", {
        headers: { Authorization: "Bearer " + token },
      });
      const end = Date.now();
      const snapshot = await read("matches/demo");
      const ball = snapshot.balls.find((b: { seq: number }) => b.seq === s.seq);
      assert.ok(ball);
      const serverTime = ball.timestamp + s.ageMs;
      lower = Math.max(lower, serverTime - end);
      upper = Math.min(upper, serverTime - start);
      n++;
    }
    assert.ok(lower <= upper, "Inconsistent clocks. Discard run.");
    return {
      samples: n,
      lower,
      upper,
      offset: Math.round((lower + upper) / 2),
    };
  };
}
