import { Alerts } from "./extras.js";
import { createRoot } from "react-dom/client";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  CircleHelp,
  Radio,
  Trophy,
  UserRound,
  X,
  LogOut,
  ChartNoAxesColumn,
  MessagesSquare,
  ReceiptText,
} from "lucide-react";
import { current, type Prediction } from "../shared/game.js";
import { useLive, api, base, saved, save, type Session } from "./live.js";
import { Banner, Players, Scorecard, Feed } from "./score.js";
import { Lounge, Predict, Ranks } from "./fans.js";
import "./style.css";
function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-labelledby="modalTitle">
      <h2 id="modalTitle">
        {title}
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </h2>
      {children}
    </dialog>
  );
}
function Privacy() {
  return (
    <>
      <p>
        This interview demo uses fictional teams and simulated deliveries.
        Anyone can read the scoreboard, chat, public display names and ranking.
        Use a nickname and a unique password.
      </p>
      <p>
        We store your email and password hash to sign you in, plus your picks
        and approved chat. We temporarily count requests by network address or
        account to limit abuse. Wicket alerts store a device subscription until
        removal. Turn alerts off in Profile.
      </p>
      <p>
        Chat messages are sent to Google Gemini for moderation. Supported
        questions and simulated facts may also go to Gemini. Free-tier inputs
        may be used to improve Google products. Never enter sensitive
        information. Optional voice input may use your browser’s speech service.
      </p>
      <p>
        This browser saves your session and a public score snapshot. Sign out on
        shared devices. The event runs through January 31, 2027. The operator
        plans to remove demo accounts and messages at teardown, including
        backups after verification.
      </p>
    </>
  );
}
function Access({
  register,
  change,
  done,
}: {
  register: boolean;
  change: () => void;
  done: (s: Session) => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      done(
        await api<Session>(
          "/api/auth/" + (register ? "signup" : "login"),
          Object.fromEntries(new FormData(e.currentTarget)),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      {register && (
        <label>
          Display name
          <input
            name="name"
            minLength={2}
            maxLength={40}
            required
            autoComplete="nickname"
          />
        </label>
      )}
      <label>
        Email
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          minLength={8}
          maxLength={72}
          required
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      {register && (
        <>
          <small>At least 8 characters with letters and numbers.</small>
          <details>
            <summary>Privacy and public display names</summary>
            <Privacy />
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary wide" disabled={busy}>
        {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
      </button>
      <button type="button" className="link wide" onClick={change}>
        {register ? "Already registered? Sign in" : "New here? Create account"}
      </button>
    </form>
  );
}
function Admin() {
  const [stats, setStats] = useState<Record<string, unknown>>(),
    [error, setError] = useState("");
  async function refresh() {
    try {
      setStats(await api(base + "/admin"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <h3>Simulation</h3>
      <pre>{JSON.stringify(stats, null, 2)}</pre>
      <button
        onClick={async () => {
          try {
            await api(base + "/simulate", {});
            await refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Generate one ball
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function App() {
  const { data, status, revision } = useLive();
  const [section, open] = useState("Overview"),
    [modal, show] = useState(""),
    [session, sessionSet] = useState(() => saved<Session>("account"));
  const [history, setHistory] = useState<Prediction[]>([]),
    [version, refresh] = useState(0),
    [error, setError] = useState("");
  const user = session?.user,
    online = status === "Connected";
  function account(s: Session | null) {
    save("account", s);
    sessionSet(s);
    show("");
    setHistory([]);
    setError("");
  }
  useEffect(() => {
    const expired = () => {
      account(null);
      show("Sign in");
    };
    window.addEventListener("expired", expired);
    return () => window.removeEventListener("expired", expired);
  }, []);
  useEffect(() => {
    let active = true;
    if (user && online)
      api<{ predictions: Prediction[] }>(base + "/predictions")
        .then(({ predictions }) => {
          if (active) {
            setHistory(predictions);
            setError("");
          }
        })
        .catch(() => {
          if (active) setError("Prediction history unavailable.");
        });
    return () => {
      active = false;
    };
  }, [user, revision, version, online]);
  const props = data && { data, user, online, login: () => show("Sign in") };
  const leaderboard = section === "Leaderboard";
  return (
    <>
      <header>
        <nav>
          <button
            className="logo"
            onClick={() => open("Overview")}
            aria-label="Krikbuzz Live home"
          >
            <img src="/mark.svg" alt="" />
            Krikbuzz <em>Live</em>
          </button>
          <div className="navlinks">
            <button
              aria-pressed={!leaderboard}
              onClick={() => open("Overview")}
            >
              <Radio />
              Match centre
            </button>
            <button
              aria-pressed={leaderboard}
              onClick={() => open("Leaderboard")}
            >
              <Trophy />
              Leaderboard
            </button>
          </div>
          <button
            className="help"
            aria-label="Help"
            onClick={() => show("How to play")}
          >
            <CircleHelp />
          </button>
          {user ? (
            <button className="account" onClick={() => show("Profile")}>
              <UserRound />
              {user.name}
            </button>
          ) : (
            <>
              <button className="signin" onClick={() => show("Sign in")}>
                Sign in
              </button>
              <button className="primary" onClick={() => show("Join free")}>
                Join free
              </button>
            </>
          )}
        </nav>
      </header>
      <main>
        {!online && (
          <div className="status" role="status">
            {status} ·{" "}
            {data ? "Last known score shown." : "Waiting for the match feed…"}{" "}
            {status !== "Connecting" && (
              <button onClick={() => location.reload()}>Retry</button>
            )}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {data && props && (
          <>
            <Banner data={data} status={status} />
            <div className="tabs">
              {[
                "Overview",
                "Scorecard",
                "Commentary",
                "Leaderboard",
                "Fan zone",
              ].map((s, i) => {
                const Icon = [
                  Radio,
                  ReceiptText,
                  ChartNoAxesColumn,
                  Trophy,
                  MessagesSquare,
                ][i];
                return (
                  <button
                    key={s}
                    aria-pressed={section === s}
                    onClick={() => open(s)}
                  >
                    <Icon />
                    {s}
                  </button>
                );
              })}
              <span className={online ? "connection" : "connection off"}>
                {status}
              </span>
            </div>
            <div className={"layout " + (section === "Fan zone" ? "zone" : "")}>
              <div className="stack content">
                {section === "Overview" ? (
                  <>
                    <section className="panel">
                      <Players card={current(data.match)} />
                    </section>
                    <Feed balls={data.balls} />
                  </>
                ) : section === "Scorecard" ? (
                  <Scorecard data={data} />
                ) : section === "Commentary" ? (
                  <Feed balls={data.balls} archive />
                ) : leaderboard ? (
                  <Ranks data={data} user={user} history={history} />
                ) : null}
              </div>
              <aside className="stack">
                <Predict
                  {...props}
                  history={history}
                  refresh={() => refresh((v) => v + 1)}
                  showHistory={
                    leaderboard ? undefined : () => open("Leaderboard")
                  }
                />
                <Lounge {...props} />
              </aside>
            </div>
            <footer>
              <span>
                Simulated match #{data.match.cycleId} · Delivery #
                {data.match.seq}
              </span>
              <button onClick={() => show("Privacy")}>Privacy</button>
              <button onClick={() => show("How to play")}>
                About this simulation
              </button>
            </footer>
          </>
        )}
      </main>
      {modal && (
        <Dialog title={modal} close={() => show("")}>
          {modal === "Privacy" ? (
            <Privacy />
          ) : modal === "How to play" ? (
            <>
              <p>
                Follow two fictional teams in a continuous simulation. Scores
                update every few seconds. A star marks the striker.
              </p>
              <p>
                Over 1 starts at 0.1. Predict the total runs including extras
                before the first delivery. You get 10 points for an exact
                bucket, 3 for an adjacent one and 0 otherwise. Picks are final.
              </p>
              <p>
                Rankings span matches. An early finish settles the partial over
                and voids unplayed picks. Chat is AI moderated. Ask the Match
                uses verified data. A small local language model writes each new
                line. If validation fails, you’ll see the score feed instead.
              </p>
            </>
          ) : user ? (
            <>
              <h3>{user.name}</h3>
              <p>
                {user.email} · {user.role}
              </p>
              <button
                onClick={() => {
                  open("Leaderboard");
                  show("");
                }}
              >
                My predictions
              </button>
              <Alerts keyString={data?.vapid ?? ""} />
              {user.role === "admin" && <Admin />}
              <button className="wide" onClick={() => account(null)}>
                <LogOut />
                Sign out
              </button>
            </>
          ) : (
            <Access
              key={modal}
              register={modal === "Join free"}
              change={() =>
                show(modal === "Join free" ? "Sign in" : "Join free")
              }
              done={account}
            />
          )}
        </Dialog>
      )}
    </>
  );
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => console.warn("Offline storage unavailable"));
createRoot(document.getElementById("root")!).render(<App />);
