import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  bucket,
  canPredict,
  current,
  deliver,
  draw,
  initial,
  overs,
  points,
  rate,
  type Outcome,
} from "../shared/game.js";
import { Store } from "../server/store.js";
const play = (...outcomes: Outcome[]) =>
  outcomes.reduce((m, b) => deliver(m, b).match, initial(1));
test("early chase settles the partial over including extras, voids future picks and rejects stale cycles", (t) => {
  const db = new Store(":memory:", 2);
  t.after(() => db.db.close());
  db.run("INSERT INTO users(name,email,hash) VALUES('fan','test','test')");
  for (const over of [1, 2])
    db.predict(1, { cycleId: 1, innings: 2, over, bucket: "6-10" });
  for (let i = 0; i < 12; i++) db.tick(0);
  db.tick("Nb");
  assert.deepEqual(
    db
      .rows("SELECT over,actual,points FROM predictions")
      .map((row) => Object.assign({}, row)),
    [{ over: 1, actual: "0-5", points: 3 }],
  );
  db.tick(1);
  assert.throws(
    () => db.predict(1, { cycleId: 1, innings: 2, over: 2, bucket: "11+" }),
    { status: 409 },
  );
  assert.equal(db.leaderboard()[0].points, 3);
});
test("run rate uses integer balls", () => {
  assert.equal(overs(100), "16.4");
  assert.equal(rate(145, 100), 8.7);
  assert.equal(rate(1, 0), 0);
});
test("extras do not advance legal count, but lock the over", () => {
  const m = play("Wd", "Nb");
  assert.equal(current(m).legal, 0);
  assert.equal(current(m).extras, 2);
  assert.equal(current(m).batting[0].balls, 1);
  assert.equal(canPredict(m, 1, 1, 1), false);
  assert.equal(canPredict(m, 1, 2, 1), true);
  assert.equal(canPredict(m, 2, 2, 1), false);
});
test("strike changes for odd totals and at over end", () => {
  let m = initial();
  for (const b of [1, 2, 4, 6, 0, 0] as const) m = deliver(m, b).match;
  const c = current(m);
  assert.equal(c.striker, 0);
  assert.equal(c.batting[1].runs, 12);
  assert.equal(c.batting[1].sixes, 1);
  assert.equal(c.batting[1].fours, 1);
});
test("ten dismissals start the chase with a fresh card", () => {
  let m = initial();
  for (let i = 0; i < 10; i++) m = deliver(m, "W").match;
  assert.equal(m.cards[0].fall.length, 10);
  assert.equal(current(m).wickets, 0);
  assert.equal(m.cards.length, 2);
});
test("chase ends on a wide and cycle advances without cursor reset", () => {
  const m = play(0, 0, 0, 0, 0, 0, "Wd");
  assert.match(m.result, /10 wickets/);
  const b = deliver(m, 1).delivery;
  assert.deepEqual([b.seq, b.cycleId, b.innings], [8, 2, 1]);
});
test("bucket boundaries and distances", () => {
  assert.deepEqual([0, 5, 6, 10, 11, 32].map(bucket), [
    "0-5",
    "0-5",
    "6-10",
    "6-10",
    "11+",
    "11+",
  ]);
  assert.deepEqual(
    [points("11+", "11+"), points("6-10", "11+"), points("0-5", "11+")],
    [10, 3, 0],
  );
});
test("seeded extended play maintains team and bowler totals", () => {
  let seed = 17,
    m = initial();
  for (let i = 1; i <= 3000; i++) {
    const b = draw(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    m = deliver(m, b).match;
    const c = current(m);
    assert.equal(m.seq, i);
    assert.equal(
      c.runs,
      c.batting.reduce((s, p) => s + p.runs, c.extras),
    );
    assert.equal(
      c.legal,
      c.bowling.reduce((s, p) => s + p.balls, 0),
    );
  }
  assert.ok(m.cycleId > 10);
});
test("exclusive ownership, restart and exactly-once partial settlement", () => {
  const dir = mkdtempSync(join(tmpdir(), "krik-")),
    file = join(dir, "test.sqlite");
  let db = new Store(file, 1);
  try {
    db.run("INSERT INTO users(name,email,hash) VALUES('fan','fan','test')");
    db.predict(1, { innings: 2, over: 1, bucket: "0-5" });
    for (let i = 0; i < 6; i++) db.tick(0);
    db.tick("Wd");
    assert.equal(db.leaderboard()[0].points, 10);
    assert.throws(() => new Store(file, 1), /locked|busy/i);
    db.db.close();
    db = new Store(file, 1);
    db.tick(1);
    assert.equal(db.match().seq, 8);
    assert.equal(db.leaderboard()[0].points, 10);
    assert.equal(db.balls(3, 8).length, 5);
  } finally {
    db.db.close();
    rmSync(dir, { recursive: true });
  }
});
