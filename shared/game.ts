export const teams = [
  {
    name: "Chennai Comets",
    code: "CHE",
    players: [
      "Aarav Nair",
      "Dev Menon",
      "Kiran Raj",
      "Sahil Bose",
      "Jai Iyer",
      "Abi Sen",
      "Arun Das",
      "Ravi Paul",
      "Ashwin Rao",
      "Manu Lal",
      "Hari Dev",
    ],
  },
  {
    name: "Mumbai Waves",
    code: "MUM",
    players: [
      "Rohan Shah",
      "Neel Patel",
      "Kabir Khan",
      "Samir Roy",
      "Vihaan Sethi",
      "Ayan Kapur",
      "Adil Gill",
      "Nikhil Jain",
      "Rishab Verma",
      "Parth Mehta",
      "Akash Singh",
    ],
  },
];
export const buckets = ["0-5", "6-10", "11+"] as const;
export type Bucket = (typeof buckets)[number];
export const bucket = (runs: number): Bucket =>
  buckets[runs < 6 ? 0 : runs <= 10 ? 1 : 2];
export const points = (guess: Bucket, actual: Bucket) =>
  [10, 3, 0][Math.abs(buckets.indexOf(guess) - buckets.indexOf(actual))];
export const overs = (balls: number) =>
  Math.floor(balls / 6) + "." + (balls % 6);
export const rate = (runs: number, balls: number, factor = 6) =>
  balls ? Number(((runs * factor) / balls).toFixed(2)) : 0;
export type Outcome = 0 | 1 | 2 | 3 | 4 | 6 | "W" | "Wd" | "Nb";
export function draw(random = Math.random): Outcome {
  const roll = random();
  return roll < 0.28
    ? 0
    : roll < 0.61
      ? 1
      : roll < 0.72
        ? 2
        : roll < 0.735
          ? 3
          : roll < 0.855
            ? 4
            : roll < 0.92
              ? 6
              : roll < 0.963
                ? "W"
                : roll < 0.988
                  ? "Wd"
                  : "Nb";
}
function card(team: number) {
  return {
    team,
    runs: 0,
    wickets: 0,
    legal: 0,
    extras: 0,
    wides: 0,
    noBalls: 0,
    striker: 0,
    partner: 1,
    partnership: 0,
    started: 0,
    overRuns: 0,
    fall: [] as string[],
    finished: false,
    batting: teams[team].players.map((name) => ({
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: "",
    })),
    bowling: teams[1 - team].players
      .slice(-5)
      .map((name) => ({ name, runs: 0, balls: 0, wickets: 0 })),
  };
}
export type Card = ReturnType<typeof card>;
export function initial(limit = 20, cycleId = 1, seq = 0) {
  return {
    matchId: "demo",
    cycleId,
    seq,
    limit,
    cards: [card((cycleId - 1) % 2)],
    result: "",
    updated: Date.now(),
  };
}
export type Match = ReturnType<typeof initial>;
export const current = (m: Match) => m.cards[m.cards.length - 1];
export function chase(m: Match) {
  const c = current(m),
    target = m.cards.length === 2 ? m.cards[0].runs + 1 : 0,
    need = Math.max(0, target - c.runs),
    left = m.limit * 6 - c.legal;
  return { target, need, left, required: rate(need, left) };
}
export function canPredict(
  m: Match,
  cycle: number,
  innings: number,
  over: number,
) {
  return (
    m.cycleId === cycle &&
    !m.result &&
    innings >= m.cards.length &&
    innings <= 2 &&
    over > 0 &&
    over <= m.limit &&
    Number.isInteger(over) &&
    Number.isInteger(innings) &&
    over > (m.cards[innings - 1]?.started ?? 0)
  );
}
export function upcoming(m: Match) {
  let innings = m.cards.length,
    over = current(m).started + 1;
  if (over > m.limit) {
    innings++;
    over = 1;
  }
  return canPredict(m, m.cycleId, innings, over)
    ? { cycleId: m.cycleId, innings, over }
    : null;
}
export type CommentaryStatus = "pending" | "fallback" | "ai";
export type CommentarySource = "local-neural" | "score";
export function deliver(previous: Match, outcome: Outcome, now = Date.now()) {
  const m = previous.result
    ? initial(previous.limit, previous.cycleId + 1, previous.seq)
    : structuredClone(previous);
  const c = current(m),
    innings = m.cards.length,
    over = Math.floor(c.legal / 6) + 1,
    ball = (c.legal % 6) + 1;
  const batter = c.batting[c.striker],
    nonStriker = c.batting[c.partner].name,
    bowler = c.bowling[(over - 1) % 5];
  const extrasType =
    outcome === "Wd" ? "wide" : outcome === "Nb" ? "no-ball" : null;
  const extras = extrasType ? 1 : 0,
    batterRuns = typeof outcome === "number" ? outcome : 0,
    runs = batterRuns + extras,
    isWicket = outcome === "W";
  if (c.started !== over) {
    c.started = over;
    c.overRuns = 0;
  }
  c.overRuns += runs;
  c.runs += runs;
  c.partnership += runs;
  c.extras += extras;
  bowler.runs += runs;
  if (outcome === "Wd") c.wides++;
  if (outcome === "Nb") c.noBalls++;
  if (!extras) {
    c.legal++;
    bowler.balls++;
  }
  if (outcome !== "Wd") batter.balls++;
  batter.runs += batterRuns;
  if (outcome === 4) batter.fours++;
  if (outcome === 6) batter.sixes++;
  const swap = () => {
    [c.striker, c.partner] = [c.partner, c.striker];
  };
  if (isWicket) {
    c.wickets++;
    bowler.wickets++;
    batter.out = "b " + bowler.name;
    c.partnership = 0;
    c.fall.push(
      c.runs +
        "–" +
        c.wickets +
        " (" +
        batter.name +
        ", " +
        overs(c.legal) +
        ")",
    );
    if (c.wickets < 10) c.striker = c.wickets + 1;
  } else if (batterRuns % 2) swap();
  const fullOver = !extras && c.legal % 6 === 0;
  if (fullOver) swap();
  const { target, need, left, required } = chase(m);
  c.finished = c.wickets === 10 || !left || (innings === 2 && !need);
  m.updated = now;
  m.seq++;
  const description =
    extrasType ??
    (isWicket
      ? "bowled"
      : batterRuns === 0
        ? "no run"
        : batterRuns + " run" + (batterRuns === 1 ? "" : "s"));
  const delivery = {
    type: "ball" as const,
    matchId: m.matchId,
    cycleId: m.cycleId,
    seq: m.seq,
    innings,
    over,
    ball,
    outcome,
    batsman: batter.name,
    nonStriker,
    bowler: bowler.name,
    runs,
    batterRuns,
    extras,
    extrasType,
    isLegal: !extras,
    isWicket,
    wicketType: isWicket ? "bowled" : null,
    totalRuns: c.runs,
    totalWickets: c.wickets,
    legalBalls: c.legal,
    overs: overs(c.legal),
    runRate: rate(c.runs, c.legal),
    overRuns: c.overRuns,
    overEnd: fullOver || c.finished,
    inningsEnd: c.finished,
    target,
    need,
    left,
    required,
    timestamp: now,
    commentary: bowler.name + " to " + batter.name + ", " + description + ".",
    commentaryStatus: "pending" as CommentaryStatus,
    commentarySource: "score" as CommentarySource,
  };
  if (c.finished) {
    if (innings === 1) m.cards.push(card(1 - c.team));
    else
      m.result =
        need === 0
          ? teams[c.team].name + " won by " + (10 - c.wickets) + " wickets"
          : need === 1
            ? "Match tied"
            : teams[1 - c.team].name + " won by " + (need - 1) + " runs";
  }
  return { match: m, delivery };
}
export type Ball = ReturnType<typeof deliver>["delivery"];
export interface User {
  id: number;
  name: string;
  email: string;
  role: "fan" | "admin";
}
export interface Prediction {
  cycleId: number;
  innings: number;
  over: number;
  bucket: Bucket;
  actual: Bucket | null;
  points: number | null;
}
export interface Rank {
  name: string;
  userId: number;
  points: number;
  played: number;
  correct: number;
}
export interface Chat {
  id: number;
  name: string;
  text: string;
  timestamp: number;
}
export interface Summary {
  cycleId: number;
  innings: number;
  highlights: string[];
  ai: boolean;
}
export interface Snapshot {
  match: Match;
  balls: Ball[];
  chat: Chat[];
  leaderboard: Rank[];
  summaries: Summary[];
  moderation: boolean;
  vapid: string;
}
