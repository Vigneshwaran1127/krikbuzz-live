import { Voice } from "./extras.js";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  LockKeyhole,
  Target,
  Trophy,
  Send,
  Sparkles,
  MessageCircle,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import {
  upcoming,
  buckets,
  type Bucket,
  type Snapshot,
  type Prediction,
  type User,
} from "../shared/game.js";
import { time } from "./score.js";
import { api, base } from "./live.js";
export type FanProps = {
  data: Snapshot;
  user?: User;
  login: () => void;
  online: boolean;
};
export function Predict({
  data,
  user,
  login,
  online,
  history,
  refresh,
  showHistory,
}: {
  history: Prediction[];
  refresh: () => void;
  showHistory?: () => void;
} & FanProps) {
  const target = upcoming(data.match);
  const pick = history.find(
    (p) =>
      p.over === target?.over &&
      p.innings === target?.innings &&
      p.cycleId === target?.cycleId,
  );
  const [selection, select] = useState<{ id: string; bucket: Bucket }>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const key = JSON.stringify(target),
    choice = selection?.id === key ? selection.bucket : null;
  async function lock() {
    if (!user) return login();
    if (!choice || !target) return;
    setBusy(true);
    setError("");
    try {
      await api(base + "/predictions", { ...target, bucket: choice });
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel predict">
      <h2>
        <Target />
        Predict the over <span className="points">+10 pts</span>
      </h2>
      <div className="pad">
        {target ? (
          <>
            <p>
              How many runs in <b>over {target.over}</b>?
            </p>
            <small>
              Innings {target.innings} · Locks at the first delivery
            </small>
            <div className="choices">
              {buckets.map((v) => (
                <button
                  key={v}
                  aria-pressed={(pick?.bucket ?? choice) === v}
                  disabled={!!pick || busy || !online}
                  onClick={() => {
                    select({ id: key, bucket: v });
                    setError("");
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
            <button
              className="primary wide"
              disabled={busy || !!pick || !online || (!choice && !!user)}
              onClick={lock}
            >
              {pick ? (
                <>
                  <LockKeyhole />
                  Prediction locked
                </>
              ) : busy ? (
                "Saving…"
              ) : user ? (
                <>
                  Lock prediction <ArrowRight />
                </>
              ) : (
                <>
                  Sign in to predict <ArrowRight />
                </>
              )}
            </button>
          </>
        ) : (
          <p>Predictions open with the next match.</p>
        )}
        {error && <p role="alert">{error}</p>}
        {showHistory && user && (
          <button className="link wide" onClick={showHistory}>
            My predictions <ChevronRight />
          </button>
        )}
      </div>
    </section>
  );
}
export function Ranks({
  data,
  user,
  history,
}: {
  data: Snapshot;
  user?: User;
  history: Prediction[];
}) {
  const board = data.leaderboard,
    rank = board.findIndex((r) => r.userId === user?.id),
    me = board[rank];
  return (
    <>
      <section className="panel">
        <h2>
          <Trophy />
          Leaderboard
        </h2>
        {me && (
          <div className="pad stats">
            Rank #{rank + 1} · {me.points} pts ·{" "}
            {me.played ? Math.round((me.correct / me.played) * 100) : 0}%
            correct
          </div>
        )}
        {board.length ? (
          <table>
            <thead>
              <tr>
                <th>Fan</th>
                <th>Played</th>
                <th>Exact</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {board.map((r, i) => (
                <tr key={r.userId} className={r === me ? "stats" : ""}>
                  <td>
                    {i + 1}. {r.name}
                  </td>
                  <td>{r.played}</td>
                  <td>{r.correct}</td>
                  <td>{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="pad">
            Make the first prediction to join the leaderboard.
          </p>
        )}
      </section>
      <section className="panel">
        <h2>
          <Target />
          My predictions
        </h2>
        {history.length ? (
          <table>
            <thead>
              <tr>
                <th>Match / Inn / Over</th>
                <th>Pick</th>
                <th>Actual</th>
                <th>Pts</th>
              </tr>
            </thead>
            <tbody>
              {history.map((p) => (
                <tr key={[p.cycleId, p.innings, p.over].join("-")}>
                  <td>
                    {p.cycleId} / {p.innings} / {p.over}
                  </td>
                  <td>{p.bucket}</td>
                  <td>{p.actual ?? "Locked"}</td>
                  <td>{p.points ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="pad">
            {user
              ? "Your picks will appear here."
              : "Sign in to view your picks."}
          </p>
        )}
      </section>
    </>
  );
}
type Answer = { question: string; answer: string; seq: number; ai: boolean };
export function Lounge({ data, user, login, online }: FanProps) {
  const [ask, setAsk] = useState(false),
    [text, write] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [answers, remember] = useState<Answer[]>([]);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [data.chat, answers, ask]);
  async function send(question: string) {
    if (!ask && !user) return login();
    if (!question.trim() || busy) return;
    setError("");
    setBusy(true);
    try {
      if (ask) {
        const a = await api<Answer>(base + "/ask", { question });
        remember((all) => [...all, { ...a, question }].slice(-20));
      } else await api(base + "/chat", { text: question });
      write("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const unavailable = !ask && !data.moderation;
  return (
    <section className="panel lounge">
      <div className="switch">
        {["Fan chat", "Ask the Match"].map((v, i) => (
          <button
            key={v}
            aria-pressed={ask === !!i}
            disabled={busy}
            onClick={() => {
              setAsk(!!i);
              write("");
              setError("");
            }}
          >
            {i ? <Sparkles /> : <MessageCircle />}
            {v}
          </button>
        ))}
      </div>
      <div className="pad">
        <div className="log" ref={log} aria-live="polite">
          {ask ? (
            <>
              {!answers.length && (
                <small>
                  Ask about this simulated match using verified scores.
                </small>
              )}
              {answers.map((a, i) => (
                <div key={i}>
                  <b>{a.question}</b>
                  <p>{a.answer}</p>
                  <small>
                    {a.ai ? "AI assisted" : "Verified stats"} · Ball #{a.seq}
                  </small>
                </div>
              ))}
            </>
          ) : data.chat.length ? (
            data.chat.map((m) => (
              <div key={m.id}>
                <b>{m.name}</b>
                <time>{time(m.timestamp)}</time>
                <p>{m.text}</p>
              </div>
            ))
          ) : (
            <div className="empty">
              <MessageCircle />
              <b>Be the first to chat</b>
              <small>Share your take on the match.</small>
            </div>
          )}
        </div>
        {ask && (
          <div className="suggestions">
            {[
              "Who is the top scorer?",
              "What happened in the last over?",
              "Compare both teams",
            ].map((q) => (
              <button
                key={q}
                disabled={busy || !online}
                onClick={() => {
                  write(q);
                  void send(q);
                }}
              >
                {q}
              </button>
            ))}
          </div>
        )}
        {ask && online && !busy && <Voice write={write} />}
        {!online ? (
          <p role="status">Waiting for connection…</p>
        ) : unavailable ? (
          <p role="status">Chat moderation is temporarily unavailable.</p>
        ) : !ask && !user ? (
          <button className="wide" onClick={login}>
            Sign in to chat
          </button>
        ) : (
          <form
            className="send"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <input
              aria-label={ask ? "Question" : "Message"}
              placeholder={ask ? "Ask about the match…" : "Write a message…"}
              maxLength={ask ? 250 : 300}
              value={text}
              disabled={busy}
              onChange={(e) => write(e.target.value)}
            />
            <button
              className="primary"
              aria-label="Send"
              disabled={busy || !text.trim()}
            >
              <Send />
            </button>
          </form>
        )}
        {busy && (
          <small role="status">
            {ask ? "Checking match facts…" : "Checking message…"}
          </small>
        )}
        {error && (
          <p role="alert">
            {error} {ask && <button onClick={() => send(text)}>Retry</button>}
          </p>
        )}
      </div>
    </section>
  );
}
