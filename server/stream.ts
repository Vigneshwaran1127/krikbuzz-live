import type { Server } from "node:http";
import { isIP } from "node:net";
import { WebSocketServer, WebSocket } from "ws";
import type { Store } from "./store.js";
import type { Ball } from "../shared/game.js";
export function cursor(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value))
  )
    return null;
  return Number(value);
}
type Peer = {
  socket: WebSocket;
  alive: boolean;
  last: number;
  buffer: Ball[] | null;
};
export const congested = (size: number) => size > 1024 * 1024;
export function streams(
  server: Server,
  store: Store,
  origin?: string,
  proxyHops = 0,
) {
  const addresses = new Map<string, { active: number; attempts: number[] }>();
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 1024,
    perMessageDeflate: false,
  });
  const rooms = new Map<string, Set<Peer>>([["demo", new Set()]]);
  function send(p: Peer, data: unknown) {
    if (p.socket.readyState !== WebSocket.OPEN) return false;
    if (congested(p.socket.bufferedAmount)) {
      p.socket.terminate();
      return false;
    }
    p.socket.send(JSON.stringify(data));
    return true;
  }
  function apply(p: Peer, b: Ball) {
    if (b.seq <= p.last) return true;
    if (b.seq !== p.last + 1) {
      p.socket.close(1011, "Gap");
      return false;
    }
    if (!send(p, b)) return false;
    p.last = b.seq;
    return true;
  }
  function publish(
    event: { type: string; [key: string]: unknown },
    matchId = "demo",
  ) {
    for (const peer of rooms.get(matchId) ?? []) {
      if (event.type !== "ball") {
        send(peer, event);
        continue;
      }
      const b = event as Ball;
      if (peer.buffer) {
        if (peer.buffer.length >= 512) peer.socket.terminate();
        else peer.buffer.push(b);
      } else apply(peer, b);
    }
  }
  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => socket.destroy());
    const forwarded = req.headers["x-forwarded-for"]
      ?.toString()
      .split(",")
      .at(-proxyHops)
      ?.trim();
    const ip =
      proxyHops && forwarded && isIP(forwarded)
        ? forwarded
        : (req.socket.remoteAddress ?? "unknown");
    const now = Date.now();
    const group = addresses.get(ip) ?? { active: 0, attempts: [] as number[] };
    group.attempts = group.attempts.filter((t) => t > now - 60000);
    if (group.active >= 128 || group.attempts.length >= 240) {
      socket.end("HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n");
      return;
    }
    group.attempts.push(now);
    addresses.set(ip, group);
    let url: URL;
    try {
      url = new URL(req.url ?? "", "http://localhost");
    } catch {
      return socket.destroy();
    }
    const room = rooms.get(url.searchParams.get("matchId") ?? "");
    if (
      url.searchParams.getAll("matchId").length !== 1 ||
      url.searchParams.getAll("since").length > 1
    ) {
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    const since = cursor(
      url.searchParams.get("since") ?? String(store.match().seq),
    );
    if (
      url.pathname !== "/ws" ||
      !room ||
      since === null ||
      since > store.match().seq ||
      room.size >= 2000 ||
      (req.headers.origin && origin && req.headers.origin !== origin)
    ) {
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      group.active++;
      const p: Peer = { socket: ws, last: since, alive: true, buffer: [] };
      room.add(p);
      ws.on("error", () => ws.terminate())
        .on("close", () => {
          group.active--;
          room.delete(p);
        })
        .on("pong", () => {
          p.alive = true;
        })
        .on("message", () => ws.close(1008, "Read-only"));
      const high = store.match().seq;
      let stalled = 0;
      function replay() {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (ws.bufferedAmount > 256 * 1024) {
          if (++stalled > 1500) return ws.terminate();
          setTimeout(replay, 20);
          return;
        }
        stalled = 0;
        try {
          if (p.last < high) {
            const page = store.balls(p.last, high);
            if (!page.length) return ws.close(1011, "Replay gap");
            for (const b of page) if (!apply(p, b)) return;
            setImmediate(replay);
            return;
          }
          for (const b of p.buffer ?? []) if (!apply(p, b)) return;
          p.buffer = null;
          send(p, { type: "match_state", match: store.match(), synced: true });
        } catch {
          ws.close(1011, "Replay unavailable");
        }
      }
      setImmediate(replay);
    });
  });
  const heartbeat = setInterval(() => {
    for (const [ip, g] of addresses)
      if (!g.active && g.attempts[g.attempts.length - 1] <= Date.now() - 60000)
        addresses.delete(ip);
    for (const room of rooms.values())
      for (const p of room) {
        if (!p.alive) p.socket.terminate();
        else {
          p.alive = false;
          p.socket.ping();
        }
      }
  }, 20000);
  return {
    publish,
    count: () => wss.clients.size,
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
