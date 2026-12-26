import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import {
  initial,
  deliver,
  canPredict,
  bucket,
  points,
  type Match,
  type Outcome,
  type Ball,
  type Bucket,
  type Rank,
  type Chat,
  type Summary,
} from "../shared/game.js";

export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export class Store {
  db: DatabaseSync;
  constructor(file: string, overs: number) {
    if (file !== ":memory:")
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(file);
    try {
      if (file !== ":memory:") chmodSync(file, 0o600);
      this.db.exec(`
 PRAGMA locking_mode=EXCLUSIVE;
 PRAGMA journal_mode=WAL;
 PRAGMA synchronous=FULL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,role TEXT DEFAULT 'fan' CHECK(role IN ('fan','admin')),created INTEGER DEFAULT(unixepoch()));
 CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY,state TEXT NOT NULL,created INTEGER DEFAULT(unixepoch()));
 CREATE TABLE IF NOT EXISTS balls(matchId TEXT,seq INTEGER,cycleId INTEGER,innings INTEGER,over INTEGER,body TEXT NOT NULL,pending INTEGER,PRIMARY KEY(matchId,seq));
 CREATE INDEX IF NOT EXISTS byOver ON balls(matchId,cycleId,innings,over,seq);
 CREATE INDEX IF NOT EXISTS jobs ON balls(seq) WHERE pending=1;
 CREATE TABLE IF NOT EXISTS predictions(userId INTEGER REFERENCES users(id),matchId TEXT DEFAULT 'demo',cycleId INTEGER,innings INTEGER,over INTEGER,bucket TEXT,actual TEXT,points INTEGER,created INTEGER DEFAULT(unixepoch()),PRIMARY KEY(userId,matchId,cycleId,innings,over));
 CREATE INDEX IF NOT EXISTS settlement ON predictions(matchId,cycleId,innings,over);
 CREATE INDEX IF NOT EXISTS standings ON predictions(matchId,userId,points);
 CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY,matchId TEXT DEFAULT 'demo',userId INTEGER REFERENCES users(id),text TEXT,timestamp INTEGER,moderation TEXT DEFAULT 'approved');
 CREATE INDEX IF NOT EXISTS history ON chat(matchId,id);
 CREATE TABLE IF NOT EXISTS summaries(cycleId INTEGER,innings INTEGER,stats TEXT,body TEXT,created INTEGER DEFAULT(unixepoch()),PRIMARY KEY(cycleId,innings));
 CREATE INDEX IF NOT EXISTS summaryJobs ON summaries(cycleId,innings) WHERE body IS NULL;
 CREATE INDEX IF NOT EXISTS ends ON balls(matchId,cycleId,seq) WHERE json_extract(body,'$.overEnd')=1;
 CREATE TABLE IF NOT EXISTS phrases(outcome TEXT PRIMARY KEY,phrase TEXT);
 CREATE TABLE IF NOT EXISTS calls(time INTEGER);
 CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY,userId INTEGER REFERENCES users(id),body TEXT);
 `);
      this.run(
        "INSERT OR IGNORE INTO matches(id,state) VALUES('demo',?)",
        JSON.stringify(initial(overs)),
      );
    } catch (err) {
      this.db.close();
      throw err;
    }
  }
  run(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args);
  }
  rows<T>(sql: string, ...args: SQLInputValue[]): T[] {
    return this.db.prepare(sql).all(...args) as T[];
  }
  read<T>(sql: string, ...args: SQLInputValue[]): T[] {
    return this.rows<{ body: string }>(sql, ...args).map((row) =>
      JSON.parse(row.body),
    );
  }
  match() {
    return this.read<Match>(
      "SELECT state AS body FROM matches WHERE id='demo'",
    )[0];
  }
  transaction<T>(action: () => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = action();
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }
  balls(since: number, end: number, limit = 128) {
    return this.read<Ball>(
      "SELECT body FROM balls WHERE matchId='demo' AND seq>? AND seq<=? ORDER BY seq LIMIT ?",
      since,
      end,
      limit,
    );
  }
  chat() {
    return this.rows<Chat>(
      "SELECT c.id,u.name,c.text,c.timestamp FROM chat c JOIN users u ON u.id=c.userId WHERE matchId='demo' ORDER BY c.id DESC LIMIT 50",
    ).reverse();
  }
  leaderboard() {
    return this.rows<Rank>(
      `SELECT u.name,p.userId,COALESCE(sum(points),0) AS points,count(p.points) AS played, sum(CASE WHEN points=10 THEN 1 ELSE 0 END) AS correct FROM predictions p JOIN users u ON u.id=p.userId WHERE p.matchId='demo' GROUP BY p.userId ORDER BY points DESC,correct DESC,p.userId`,
    );
  }
  summaries() {
    return this.read<Summary>(
      "SELECT body FROM summaries WHERE body IS NOT NULL ORDER BY cycleId DESC,innings DESC LIMIT 2",
    );
  }
  predict(
    userId: number,
    input: { cycleId?: number; innings: number; over: number; bucket: Bucket },
  ) {
    return this.transaction(() => {
      const m = this.match(),
        cycle = input.cycleId ?? m.cycleId;
      if (!canPredict(m, cycle, input.innings, input.over))
        throw new Problem(409, "This over is locked or unavailable.");
      const result = this.run(
        "INSERT INTO predictions(userId,cycleId,innings,over,bucket) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
        userId,
        cycle,
        input.innings,
        input.over,
        input.bucket,
      );
      if (!result.changes)
        throw new Problem(409, "You've already picked this over.");
      return { ...input, cycleId: cycle, points: null, actual: null };
    });
  }
  tick(outcome: Outcome) {
    return this.transaction(() => {
      const { match, delivery: b } = deliver(this.match(), outcome);
      this.run(
        "INSERT INTO balls VALUES('demo',?,?,?,?,?,1)",
        b.seq,
        b.cycleId,
        b.innings,
        b.over,
        JSON.stringify(b),
      );
      this.run(
        "UPDATE matches SET state=? WHERE id='demo'",
        JSON.stringify(match),
      );
      if (b.overEnd) {
        const actual = bucket(b.overRuns);
        this.run(
          `UPDATE predictions SET actual=?,points=CASE bucket WHEN '0-5' THEN ? WHEN '6-10' THEN ? ELSE ? END WHERE matchId='demo' AND cycleId=? AND innings=? AND over=? AND points IS NULL`,
          actual,
          points("0-5", actual),
          points("6-10", actual),
          points("11+", actual),
          b.cycleId,
          b.innings,
          b.over,
        );
      }
      if (b.inningsEnd) {
        this.run(
          "INSERT INTO summaries(cycleId,innings,stats) VALUES(?,?,?)",
          b.cycleId,
          b.innings,
          JSON.stringify(match.cards[b.innings - 1]),
        );
        this.run(
          "DELETE FROM predictions WHERE cycleId=? AND innings=? AND points IS NULL",
          b.cycleId,
          b.innings,
        );
      }
      return { match, delivery: b };
    });
  }
}
