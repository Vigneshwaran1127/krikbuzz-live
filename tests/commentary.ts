// Local only. Exercise the real worker, validation, durable patch and publication.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once, EventEmitter } from "node:events";
import { Intelligence, validLine } from "../server/ai.js";
import { LocalModel } from "../server/commentary.js";
import { corpus } from "../server/language.js";
import { checkClaim } from "./grounding.js";
import { Store } from "../server/store.js";
import { config } from "../server/config.js";
import type { Outcome } from "../shared/game.js";
const dir = mkdtempSync(join(tmpdir(), "krikbuzz-lines-"));
const db = new Store(join(dir, "lines.sqlite"), 20);
const model = new LocalModel();
const events = new EventEmitter();
const outcomes: Outcome[] = [0, 1, 2, 3, 4, 6, "W", "Wd", "Nb"];
const rows = outcomes.map((outcome) => ({
  outcome,
  generated: 0,
  forms: new Set<string>(),
  seenInTraining: 0,
  fallback: 0,
  invalidCandidates: 0,
  accepted: "",
  rejected: "",
  ms: [] as number[],
}));
let calls = 0;
const decodeMs: number[] = [];
const ai = new Intelligence(
  db,
  config({ NODE_ENV: "test", DB_FILE: ":memory:" }),
  (e) => events.emit(e.type, e),
  undefined,
  {
    async generate(input) {
      assert.equal(input.length, 1);
      calls++;
      const start = performance.now();
      const result = await model.generate(input);
      decodeMs.push(performance.now() - start);
      const row = rows.find((r) => r.outcome === input[0])!;
      for (const text of result[0]) {
        if (!validLine(row.outcome, text)) {
          row.invalidCandidates++;
          if (text && !row.rejected) row.rejected = text;
        }
      }
      return result;
    },
    close: () => model.close(),
  },
);
const distribution = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const p = (q: number) =>
    +sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)].toFixed(3);
  return {
    n: values.length,
    min: p(0),
    median: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
    max: p(1),
  };
};
try {
  for (let i = 0; i < 900; i++) {
    const row = rows[i % rows.length];
    const { delivery: b } = db.tick(row.outcome);
    const done = once(events, "commentary", {
      signal: AbortSignal.timeout(10000),
    });
    const start = performance.now();
    ai.pump();
    const [patch] = await done;
    row.ms.push(performance.now() - start);
    assert.equal(patch.seq, i + 1);
    const stored = db.balls(i, i + 1)[0];
    assert.equal(stored.commentary, patch.commentary);
    assert.equal(stored.commentarySource, patch.commentarySource);
    if (stored.commentaryStatus === "ai") {
      const form = checkClaim(stored);
      row.forms.add(form);
      if (corpus[row.outcome].some((example) => example.slice(0, -2) === form))
        row.seenInTraining++;
      assert.equal(stored.commentarySource, "local-neural");
      const text = stored.commentary
        .replace(b.batsman, "BAT")
        .replace(b.bowler, "BOWL");
      assert.ok(validLine(row.outcome, text));
      assert.ok(
        outcomes.every((o) => o === row.outcome || !validLine(o, text)),
      );
      row.generated++;
      row.accepted ||= stored.commentary;
    } else {
      assert.equal(stored.commentaryStatus, "fallback");
      assert.equal(stored.commentary, b.commentary);
      assert.equal(stored.commentarySource, "score");
      row.fallback++;
    }
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  const coldMs = rows[0].ms.shift()!;
  console.log(
    JSON.stringify(
      {
        calls,
        coldWorkerMs: +decodeMs[0].toFixed(3),
        warmWorkerMs: distribution(decodeMs.slice(1)),
        coldMs: +coldMs.toFixed(3),
        warmMs: distribution(rows.flatMap((r) => r.ms)),
        byOutcome: rows.map(({ ms, forms, ...row }) => ({
          ...row,
          distinctForms: forms.size,
          warmMs: distribution(ms),
        })),
        remote: ai.usage(),
      },
      null,
      2,
    ),
  );
  assert.equal(calls, 900);
  assert.equal(ai.commentaryFailures, 0);
} finally {
  ai.close();
  db.db.close();
  rmSync(dir, { recursive: true, force: true });
}
