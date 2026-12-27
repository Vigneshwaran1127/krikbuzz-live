import { useState } from "react";
import {
  Activity,
  ChevronDown,
  Dot,
  Radio,
  Shield,
  Timer,
  WifiOff,
  Zap,
} from "lucide-react";
import {
  current,
  chase,
  overs,
  rate,
  teams,
  type Ball,
  type Card,
  type Snapshot,
} from "../shared/game.js";
import { api, base } from "./live.js";
export const time = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
export function Crest({ team }: { team: number }) {
  return (
    <svg className="crest" viewBox="0 0 54 58" aria-hidden="true">
      <path
        d="M27 2 51 10 48 35Q43 48 27 56 11 48 6 35L3 10Z"
        fill={team ? "#38adff" : "#ffbf36"}
      />
      <path
        d="M27 6 47 13 44 34Q41 44 27 52 13 44 10 34L7 13Z"
        fill={team ? "#12488b" : "#743913"}
      />
      {team ? (
        <path
          fill="#a1eaff"
          d="M10 30Q15 12 39 17Q25 18 29 26Q33 32 44 23Q40 38 26 34Q18 31 10 35Q14 29 23 30Q19 23 10 30M15 37Q21 33 27 37T40 34Q32 48 15 37"
        />
      ) : (
        <g fill="#ffcb47">
          <path d="m44 11-11 12 10-4-13 16-9-11Z M26 15 14 28 26 21ZM41 28 28 41 35 31Z" />
          <circle cx="21" cy="34" r="9" stroke="#743913" strokeWidth="2" />
          <path
            d="M15 36q5 0 8-7"
            stroke="#fff4cc"
            strokeWidth="2"
            fill="none"
          />
        </g>
      )}
    </svg>
  );
}
function Chip({ b }: { b: Ball }) {
  return (
    <span className={"chip r" + b.outcome}>
      {b.outcome === 0 ? "•" : b.outcome}
    </span>
  );
}
export function Banner({ data, status }: { data: Snapshot; status: string }) {
  const { match: m, balls } = data,
    c = current(m),
    { target, need, left, required } = chase(m),
    online = status === "Connected";
  const teamsInOrder = [c.team, 1 - c.team];
  return (
    <section className="banner">
      <div className="meta">
        <span className={online ? "live" : "stale"}>
          {online ? <Radio size={15} /> : <WifiOff size={14} />}
          {online ? "LIVE" : status}
        </span>{" "}
        <span>{m.limit === 20 ? "T20" : m.limit + " overs"}</span>
        <i /> <span>Simulated match</span>
        <i />
        <span>Innings {m.cards.length}</span>
        <span className="last">
          <Timer size={14} /> {online ? "Updated" : "Last known"}{" "}
          {time(m.updated)}
        </span>
      </div>
      <div className="board">
        <div className="sides">
          {teamsInOrder.map((team, i) => {
            const card = m.cards.find((v) => v.team === team);
            return (
              <div className={"side " + (i ? "opponent" : "")} key={team}>
                <Crest team={team} />
                <b>
                  <span className="full">{teams[team].name}</span>
                  <span className="short">{teams[team].code}</span>
                </b>
                {card ? (
                  <div className="runs">
                    {card.runs}/{card.wickets}{" "}
                    <small>({overs(card.legal)})</small>
                  </div>
                ) : (
                  <span className="yet">Yet to bat</span>
                )}
              </div>
            );
          })}
        </div>
        <div className="metrics">
          {[
            ["Run rate", rate(c.runs, c.legal).toFixed(2)],
            ...(target
              ? [
                  ["Required", required.toFixed(2)],
                  ["Target", target],
                ]
              : [
                  ["Partnership", c.partnership],
                  ["Balls left", left],
                ]),
          ].map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </div>
      <div className="ribbon">
        <strong>
          {m.result ||
            (target
              ? teams[c.team].code +
                " need " +
                need +
                " runs from " +
                left +
                " balls"
              : teams[c.team].name + " are batting")}
        </strong>
        <div className="recent">
          Recent{" "}
          {balls.slice(-8).map((b) => (
            <Chip key={b.seq} b={b} />
          ))}
        </div>
      </div>
    </section>
  );
}
export function Players({
  card: c,
  detail = false,
}: {
  card: Card;
  detail?: boolean;
}) {
  const active = c.batting
    .filter((_, i) => i === c.striker || i === c.partner)
    .sort((a) => (a === c.batting[c.striker] ? -1 : 1));
  const batting = detail ? c.batting : active;
  const bowling = detail
    ? c.bowling
    : [c.bowling[Math.max(0, c.started - 1) % 5]];
  return (
    <div className="players">
      <table>
        <thead>
          <tr>
            <th>Batter</th>
            {["R", "B", "4s", "6s", "SR"].map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {batting.map((p) => (
            <tr key={p.name}>
              <td>
                {p.name}
                {!c.finished && p === c.batting[c.striker] && <em> *</em>}
                {detail && (
                  <small>
                    {p.out ||
                      (!c.finished && active.includes(p)
                        ? "Batting"
                        : p.balls || active.includes(p)
                          ? "Not out"
                          : "Yet to bat")}
                  </small>
                )}
              </td>
              <td>{p.runs}</td>
              <td>{p.balls}</td>
              <td>{p.fours}</td>
              <td>{p.sixes}</td>
              <td>{rate(p.runs, p.balls, 100).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th>Bowler</th>
            {["O", "R", "W", "Econ"].map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {bowling.map((p) => (
            <tr key={p.name}>
              <td>{p.name}</td>
              <td>{overs(p.balls)}</td>
              <td>{p.runs}</td>
              <td>{p.wickets}</td>
              <td>{rate(p.runs, p.balls).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {detail && (
        <div className="pad">
          <b>Extras {c.extras}</b> · {c.wides} wides, {c.noBalls} no-balls
          <p>Fall of wickets</p>
          <small>{c.fall.join(" • ") || "No wickets yet"}</small>
        </div>
      )}
    </div>
  );
}
export function Scorecard({ data }: { data: Snapshot }) {
  return (
    <>
      {data.match.cards.map((c) => (
        <section className="panel" key={c.team}>
          <h2>
            <Shield />
            {teams[c.team].name}{" "}
            <em>
              {c.runs}/{c.wickets}
            </em>
          </h2>
          <Players card={c} detail />
        </section>
      ))}
      {data.summaries.map((s) => (
        <section className="panel pad" key={s.innings + "-" + s.cycleId}>
          <h3>
            {s.ai ? "AI highlights" : "Innings summary"} · Match {s.cycleId} ·
            Innings {s.innings}
          </h3>
          {s.highlights.map((v) => (
            <p key={v}>{v}</p>
          ))}
        </section>
      ))}
    </>
  );
}
export function Feed({
  balls,
  archive = false,
}: {
  balls: Ball[];
  archive?: boolean;
}) {
  const [older, setOlder] = useState<Ball[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const all = archive
    ? [...(older.length ? older : balls)].reverse()
    : balls.slice(-7).reverse();
  const before = all.at(-1)?.seq;
  async function more() {
    setError("");
    setBusy(true);
    try {
      const r = await api<{ balls: Ball[] }>(
        base + "/history?before=" + before,
      );
      setOlder(r.balls);
    } catch {
      setError("Could not load history. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>
        <Activity />
        Ball by ball
        <span className="hint">
          <Zap size={14} /> Commentary
        </span>
      </h2>
      {archive && older.length > 0 && (
        <button className="wide" onClick={() => setOlder([])}>
          Back to live deliveries
        </button>
      )}
      {!all.length && <p className="pad">Waiting for the opening ball…</p>}
      {all.map((b) => (
        <article className="delivery" key={b.seq}>
          <b>
            {b.over - 1}.{b.ball}
          </b>
          <Chip b={b} />
          <div>
            {b.commentary}
            <small>
              {archive && "Match " + b.cycleId + " · Inn " + b.innings + " · "}
              {b.commentaryStatus === "ai"
                ? b.commentarySource === "local-neural"
                  ? "Local AI commentary"
                  : "Gemini · may reuse wording"
                : b.commentaryStatus === "pending"
                  ? "AI pending…"
                  : "Score feed · fallback"}
              <Dot size={14} />
              {b.totalRuns}/{b.totalWickets}
            </small>
          </div>
          <time>{time(b.timestamp)}</time>
        </article>
      ))}
      {error && <p role="alert">{error}</p>}
      {archive && before !== undefined && before > 1 && (
        <button className="wide" disabled={busy} onClick={more}>
          Earlier deliveries <ChevronDown size={16} />
        </button>
      )}
    </section>
  );
}
