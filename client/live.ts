import { useEffect, useState } from "react";
import type { User, Snapshot, Ball, Summary } from "../shared/game.js";
export const base = "/api/matches/demo";
export type Session = { user: User; token: string };
export function saved<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    console.warn("Local storage unavailable");
  }
}
export async function api<T>(
  url: string,
  body?: unknown,
  method?: string,
): Promise<T> {
  const session = saved<Session>("account");
  const response = await fetch(url, {
    method: method ?? (body ? "POST" : "GET"),
    headers: {
      ...(session ? { Authorization: "Bearer " + session.token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  if (response.status === 401 && session && !url.includes("/auth/"))
    window.dispatchEvent(new Event("expired"));
  const value = await response.json();
  if (!response.ok) throw Error(value.error ?? "Request failed.");
  return value;
}
export function useLive() {
  const [data, set] = useState<Snapshot | null>(() => saved<Snapshot>("score"));
  const [status, setStatus] = useState(
    navigator.onLine ? "Connecting" : "Offline",
  );
  const [revision, bump] = useState(0);
  useEffect(() => {
    let done = false,
      attempts = 0,
      timer = 0,
      socket: WebSocket | undefined,
      state: Snapshot | undefined = saved<Snapshot>("score") ?? undefined,
      cursor = state?.match.seq ?? 0;
    // The snapshot is authoritative if storage writes were interrupted between frames.
    if (state && saved<number>("cursor") !== cursor) save("cursor", cursor);
    let generation = 0;
    function update(changes: Partial<Snapshot>, persist = false) {
      if (done || !state) return;
      state = { ...state, ...changes };
      set(state);
      if (persist && state.match.seq === cursor)
        save("score", {
          ...state,
          chat: [],
          leaderboard: [],
          moderation: false,
        });
    }
    function apply(ball: Ball) {
      if (!state || ball.seq <= cursor) return;
      if (ball.seq !== cursor + 1) throw Error("Gap in deliveries");
      update({ balls: [...state.balls, ball].slice(-100) });
      cursor = ball.seq;
      save("cursor", cursor);
    }
    async function handle(raw: string, ws: WebSocket) {
      if (done || ws !== socket || !state) return;
      const e = JSON.parse(raw);
      switch (e.type) {
        case "ball":
          if (e.seq > cursor + 1) {
            const { balls } = await api<{ balls: Ball[] }>(
              base + "/balls?since=" + cursor,
            );
            if (done || socket !== ws) return;
            for (const ball of balls) apply(ball);
          }
          apply(e);
          break;
        case "match_state":
          if (e.match.seq === cursor) update({ match: e.match }, true);
          if (e.synced) {
            attempts = 0;
            setStatus("Connected");
            bump((i) => i + 1);
            const fresh = await api<Snapshot>(base);
            if (done || ws !== socket) return;
            update(
              {
                chat: fresh.chat,
                leaderboard: fresh.leaderboard,
                summaries: fresh.summaries,
                balls: state.balls.map(
                  (b) => fresh.balls.find((v) => v.seq === b.seq) ?? b,
                ),
                moderation: fresh.moderation,
                vapid: fresh.vapid,
              },
              true,
            );
          }
          break;
        case "commentary":
          update(
            {
              balls: state.balls.map((b) =>
                b.seq === e.seq
                  ? {
                      ...b,
                      commentary: e.commentary,
                      commentaryStatus: e.commentaryStatus,
                      commentarySource: e.commentarySource,
                    }
                  : b,
              ),
            },
            true,
          );
          break;
        case "chat":
          if (!state.chat.some((m) => m.id === e.message.id))
            update({ chat: [...state.chat, e.message].slice(-50) });
          break;
        case "leaderboard":
          update({ leaderboard: e.leaderboard });
          break;
        case "prediction":
          bump((i) => i + 1);
          break;
        case "innings_summary":
          update({
            summaries: [
              e.summary,
              ...state.summaries.filter(
                (s: Summary) =>
                  s.cycleId !== e.summary.cycleId ||
                  s.innings !== e.summary.innings,
              ),
            ].slice(0, 2),
          });
          break;
      }
    }
    function retry() {
      if (done) return;
      setStatus(navigator.onLine ? "Reconnecting" : "Offline");
      window.clearTimeout(timer);
      timer = window.setTimeout(
        connect,
        Math.min(15000, 500 * 2 ** attempts++) + Math.random() * 500,
      );
    }
    async function connect() {
      if (done || !navigator.onLine) return;
      const id = ++generation;
      window.clearTimeout(timer);
      try {
        if (!state) {
          const fresh = await api<Snapshot>(base);
          if (done || id !== generation || !navigator.onLine) return;
          state = fresh;
          cursor = fresh.match.seq;
          update(fresh, true);
          save("cursor", cursor);
        }
        const ws = new WebSocket(
          (location.protocol === "https:" ? "wss" : "ws") +
            "://" +
            location.host +
            "/ws?matchId=demo&since=" +
            cursor,
        );
        socket = ws;
        let pending = Promise.resolve();
        ws.onmessage = ({ data }) => {
          pending = pending
            .then(() => handle(data, ws))
            .catch(() => ws.close());
        };
        ws.onclose = () => {
          if (ws === socket) retry();
        };
        ws.onerror = () => ws.close();
      } catch {
        retry();
      }
    }
    function offline() {
      generation++;
      setStatus("Offline");
      socket?.close();
    }
    function online() {
      setStatus("Reconnecting");
      socket?.close();
      socket = undefined;
      void connect();
    }
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    void connect();
    return () => {
      done = true;
      window.clearTimeout(timer);
      socket?.close();
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  return { data, status, revision };
}
