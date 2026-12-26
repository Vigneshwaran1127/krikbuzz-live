import {
  current,
  rate,
  overs,
  teams,
  chase,
  type Match,
  type Ball,
  type Card,
} from "../shared/game.js";
export const refusal =
  "I cannot answer that question from the available match data.";
const score = (c: Card) =>
  teams[c.team].name +
  " " +
  c.runs +
  "/" +
  c.wickets +
  " after " +
  overs(c.legal) +
  " overs.";
function best<T extends { name: string }>(
  players: T[],
  value: (p: T) => number,
  unit: string,
) {
  const top = Math.max(...players.map(value));
  return players.length
    ? players
        .filter((p) => value(p) === top)
        .map((p) => p.name)
        .join(", ") +
        " with " +
        top +
        " " +
        unit +
        "."
    : "No qualifying players yet.";
}
export function highlights(c: Card) {
  return [
    score(c),
    "Top scorer: " +
      best(
        c.batting.filter((p) => p.balls),
        (p) => p.runs,
        "runs",
      ),
    "Boundaries: " +
      c.batting.reduce((s, p) => s + p.fours, 0) +
      " fours and " +
      c.batting.reduce((s, p) => s + p.sixes, 0) +
      " sixes.",
    c.extras + " extras. Run rate " + rate(c.runs, c.legal).toFixed(2) + ".",
    c.wickets
      ? "Most wickets: " + best(c.bowling, (p) => p.wickets, "wickets")
      : "No wickets fell.",
  ];
}
export function facts(question: string, m: Match, last?: Ball) {
  const q = question
    .toLowerCase()
    .trim()
    .replace(/[?.!]+$/, "")
    .replace(/[’']/g, "")
    .replace(/\s+/g, " ");
  if (!/^[a-z ]+$/.test(q)) return null;
  const c = current(m),
    { target, need, left, required } = chase(m);
  const all = m.cards.flatMap((card) => card.batting),
    bowl = m.cards.flatMap((card) => card.bowling);
  const queries: [RegExp, () => string][] = [
    [
      /^(who (is|has been)|whos|show( me)?) (the )?(top|highest|leading) (run )?scorer( so far)?$/,
      () =>
        "Top scorer: " +
        best(
          all.filter((p) => p.balls),
          (p) => p.runs,
          "runs",
        ),
    ],
    [
      /^who (has (taken|got)|took|has) (the )?most wickets$/,
      () =>
        bowl.some((p) => p.wickets)
          ? "Most wickets: " + best(bowl, (p) => p.wickets, "wickets")
          : "No wickets yet.",
    ],
    [
      /^who has (the )?(highest|best) strike rate$/,
      () =>
        "Highest strike rate: " +
        best(
          all.filter((p) => p.balls),
          (p) => rate(p.runs, p.balls, 100),
          "runs per 100 balls",
        ),
    ],
    [
      /^((whats|what is|show( me)?) (the )?)?(current )?score( now)?$/,
      () => score(c) + (m.result ? " " + m.result : ""),
    ],
    [
      /^((whats|what is) (the )?)?(current )?run rate$/,
      () =>
        "Current run rate: " +
        rate(c.runs, c.legal).toFixed(2) +
        " runs per over.",
    ],
    [
      /^how many (sixes|fours)( have been (scored|hit)| so far)?$/,
      () => {
        const key = q.includes("sixes") ? "sixes" : "fours";
        return (
          "Match total: " +
          all.reduce((s, p) => s + p[key], 0) +
          " " +
          key +
          "."
        );
      },
    ],
    [
      /^how many extras( have been conceded| so far)?$/,
      () =>
        c.extras +
        " extras in this innings, including " +
        c.wides +
        " wides and " +
        c.noBalls +
        " no-balls.",
    ],
    [
      /^what happened (in|during) (the )?(last|previous) over$/,
      () =>
        last
          ? "Innings " +
            last.innings +
            ", over " +
            last.over +
            ": " +
            last.overRuns +
            " runs. " +
            last.totalRuns +
            "/" +
            last.totalWickets +
            " at the end."
          : "No completed over yet.",
    ],
    [
      /^((what is|whats) (the )?)?target$/,
      () =>
        target
          ? "Target: " + target + "."
          : "The first innings is still underway.",
    ],
    [
      /^how many runs( are)? (required|needed|left)$/,
      () =>
        m.result ||
        (target
          ? need + " runs needed off " + left + " balls."
          : "The target is not set yet."),
    ],
    [
      /^how many balls( are)? (remain|remaining|left)$/,
      () => (c.finished ? 0 : left) + " legal balls left in this innings.",
    ],
    [
      /^((what is|whats) (the )?)?required run rate$/,
      () =>
        m.result ||
        (target
          ? "Required run rate: " + required.toFixed(2) + "."
          : "The target is not set yet."),
    ],
    [/^summari[sz]e (the )?(current )?innings$/, () => highlights(c).join(" ")],
    [
      /^compare (the |both )?teams( using available statistics)?$/,
      () =>
        m.cards.map(score).join(" ") +
        (target
          ? " " + (m.result || need + " needed off " + left + ".")
          : " The other team has yet to bat."),
    ],
  ];
  const rule = queries.find(([pattern]) => pattern.test(q));
  if (!rule) return null;
  return {
    answer: rule[1](),
    supporting: highlights(c),
    context: "Innings " + m.cards.length + " · " + overs(c.legal) + " overs",
  };
}
