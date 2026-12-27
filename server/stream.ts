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
  address: Address;
  pending?: {
    timer: NodeJS.Timeout;
    bytes: number;
    frames: { text: string; compress: boolean }[];
  };
  alive: boolean;
  last: number;
  buffer: (Ball | { frame: string; compress: boolean })[] | null;
  replayBytes: number;
};
type Address = { active: number; attempts: number[] };
// Prioritize live balls over scorecards and smooth bursts to shared networks.
// A single viewer has no wait. Even at 128 peers the last ball starts by slot 95.
export function waveDelay(position: number, active: number) {
  return active <= 3 ? 0 : Math.floor(position * Math.min(1, 96 / active));
}
export const congested = (size: number) => size > 1024 * 1024;
export function streams(
  server: Server,
  store: Store,
  origin?: string,
  proxyHops = 0,
) {
  const addresses = new Map<string, Address>();
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 1024,
    // Only compress public state snapshots. Never share a compression context
    // between messages or spend time deflating the latency-sensitive ball.
    perMessageDeflate: {
      clientNoContextTakeover: true,
      serverNoContextTakeover: true,
      serverMaxWindowBits: 11,
      threshold: 1024,
      concurrencyLimit: 4,
      zlibDeflateOptions: { level: 2, memLevel: 5 },
    },
  });
  const rooms = new Map<string, Set<Peer>>([["demo", new Set()]]);
  function send(p: Peer, frame: string, compress = false) {
    if (p.socket.readyState !== WebSocket.OPEN) return false;
    const bytes = p.pending ? Buffer.byteLength(frame) + 16 : 0;
    if (congested(p.socket.bufferedAmount + (p.pending?.bytes ?? 0) + bytes)) {
      p.socket.terminate();
      return false;
    }
    if (p.pending) {
      p.pending.frames.push({ text: frame, compress });
      p.pending.bytes += bytes;
    } else p.socket.send(frame, { compress });
    return true;
  }
  function startBurst(p: Peer, ball: string, delay: number) {
    // Release the small ball first, then the queued state and commentary in
    // their original order. A second commit joins the queue without resetting it.
    function flush() {
      const pending = p.pending;
      p.pending = undefined;
      if (pending)
        for (const item of pending.frames)
          if (!send(p, item.text, item.compress)) break;
    }
    function first() {
      if (p.socket.readyState !== WebSocket.OPEN || !p.pending) return;
      p.socket.send(ball, { compress: false });
      p.pending.bytes -= Buffer.byteLength(ball) + 16;
      p.pending.timer = setTimeout(flush, 45);
    }
    p.pending = {
      timer: setTimeout(first, delay),
      bytes: Buffer.byteLength(ball) + 16,
      frames: [],
    };
  }
  function apply(p: Peer, b: Ball, frame?: string, delay?: number) {
    if (b.seq <= p.last) return true;
    if (b.seq !== p.last + 1) {
      p.socket.close(1011, "Gap");
      return false;
    }
    if (
      frame &&
      delay !== undefined &&
      !p.pending &&
      p.socket.readyState === WebSocket.OPEN &&
      !congested(p.socket.bufferedAmount)
    )
      startBurst(p, frame, delay);
    else if (!send(p, frame ?? JSON.stringify(b))) return false;
    p.last = b.seq;
    return true;
  }
  function publish(
    event: { type: string; [key: string]: unknown },
    matchId = "demo",
  ) {
    const room = rooms.get(matchId);
    if (!room?.size) return;
    const frame = JSON.stringify(event);
    const bytes = Buffer.byteLength(frame);
    const compress = event.type === "match_state";
    const b = event as Ball;
    const positions = new Map<Address, number>();
    for (const peer of room) {
      if (peer.buffer) {
        // A state or commentary patch must never overtake its delivery.
        peer.replayBytes += bytes;
        if (peer.buffer.length >= 512 || congested(peer.replayBytes))
          peer.socket.terminate();
        else peer.buffer.push(event.type === "ball" ? b : { frame, compress });
      } else if (event.type !== "ball") {
        send(peer, frame, compress);
      } else {
        const group = peer.address;
        if (group.active > 3 && b.seq === peer.last + 1) {
          const index = positions.get(group) ?? 0;
          positions.set(group, index + 1);
          apply(peer, b, frame, waveDelay(index, group.active));
          continue;
        }
        apply(peer, b, frame);
      }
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
      const p: Peer = {
        socket: ws,
        address: group,
        last: since,
        alive: true,
        buffer: [],
        replayBytes: 0,
      };
      room.add(p);
      ws.on("error", () => ws.terminate())
        .on("close", () => {
          clearTimeout(p.pending?.timer);
          p.pending = undefined;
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
          for (const item of p.buffer ?? []) {
            if (
              "frame" in item
                ? !send(p, item.frame, item.compress)
                : !apply(p, item)
            )
              return;
          }
          p.buffer = null;
          send(
            p,
            JSON.stringify({
              type: "match_state",
              match: store.match(),
              synced: true,
            }),
            true,
          );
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
