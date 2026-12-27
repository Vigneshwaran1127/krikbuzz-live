import { notifier, endpoint, subscription } from "./push.js";
import { operations } from "./ops.js";
import express, {
  type RequestHandler,
  type ErrorRequestHandler,
} from "express";
import { createServer } from "node:http";

import type { CommentaryModel } from "./commentary.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import helmet from "helmet";
import { z } from "zod";
import { Store, Problem } from "./store.js";
import { streams, cursor } from "./stream.js";
import { tickPeriod, type Config } from "./config.js";
import { Intelligence, type Provider } from "./ai.js";
import {
  draw,
  teams,
  buckets,
  type Outcome,
  type User,
  type Snapshot,
} from "../shared/game.js";

export class Limiter {
  private events = new Map<string, number[]>();
  allow(key: string, max: number, window: number, now = Date.now()) {
    const times = (this.events.get(key) ?? []).filter((t) => t > now - window);
    if (times.length >= max) return false;
    this.events.set(key, [...times, now]);
    return true;
  }
  clearOld() {
    for (const [key, times] of this.events)
      if (times[times.length - 1] < Date.now() - 600000)
        this.events.delete(key);
  }
}
const authBody = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z
    .string()
    .min(8)
    .max(72)
    .refine((p) => Buffer.byteLength(p) <= 72),
});
const signupBody = authBody.extend({
  name: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[\p{L}\p{M}\p{N} ._'-]+$/u),
});
const prediction = z.object({
  cycleId: z.number().int().positive().optional(),
  innings: z.number().int().min(1).max(2),
  over: z.number().int().positive().max(20),
  bucket: z.enum(buckets),
});
const fields = "id,name,email,role";
export function createApp(
  c: Config,
  provider?: Provider,
  model?: CommentaryModel,
) {
  const db = new Store(c.DB_FILE, c.OVERS);
  const rounds = c.NODE_ENV === "test" ? 4 : 12;
  let stopping = false;
  // A missing account still pays the full bcrypt comparison cost. Neither
  // comparison setup nor administrator rotation should delay the simulator.
  const dummy = bcrypt.genSaltSync(rounds) + ".".repeat(31);
  let adminReady: Promise<boolean> | undefined;
  if (c.ADMIN_EMAIL) {
    const existing = db.rows<User>(
      "SELECT " + fields + " FROM users WHERE email=?",
      c.ADMIN_EMAIL,
    )[0];
    if (existing && existing.role !== "admin") {
      db.db.close();
      throw Error("Admin email belongs to an existing fan");
    }
    // Reserve the address before accepting public signups. Never authenticate
    // against a previous password during rotation or after a failed hash.
    db.run(
      "INSERT OR IGNORE INTO users(name,email,hash,role) VALUES('Match admin',?,'!','admin')",
      c.ADMIN_EMAIL,
    );
    adminReady = bcrypt
      .hash(c.ADMIN_PASSWORD, rounds)
      .then((hash) => {
        if (stopping) return false;
        return (
          db.run(
            "UPDATE users SET hash=? WHERE email=? AND role='admin'",
            hash,
            c.ADMIN_EMAIL,
          ).changes === 1
        );
      })
      .catch(() => {
        console.error("Administrator login unavailable");
        return false;
      });
  }
  const app = express(),
    server = createServer(app),
    hub = streams(server, db, c.PUBLIC_ORIGIN, c.TRUST_PROXY_HOPS),
    limits = new Limiter();
  const push = notifier(db, c);
  const ai = new Intelligence(db, c, hub.publish, provider, model);
  const ops = operations(c, db, ai, hub.count);
  let timer: NodeJS.Timeout | undefined;
  function tick(outcome: Outcome = draw()) {
    const { match, delivery } = db.tick(outcome);
    hub.publish(delivery);
    hub.publish({ type: "match_state", match });
    if (delivery.overEnd) {
      hub.publish({
        type: "prediction",
        cycleId: delivery.cycleId,
        innings: delivery.innings,
        over: delivery.over,
      });
      hub.publish({ type: "leaderboard", leaderboard: db.leaderboard() });
    }
    ai.pump();
    void push
      .notify(delivery)
      .catch(() => console.warn("Notification storage unavailable"));
    return delivery;
  }
  const maintenance = setInterval(() => limits.clearOld(), 60000);
  const work = setInterval(() => ai.pump(), 500);
  function start() {
    if (timer || stopping) return;
    const last = db.match();
    const period = tickPeriod(c);
    // Recover the existing deadline once, then use a monotonic clock. A long
    // outage earns one immediate real delivery, never fabricated catch-up balls.
    const age = Math.max(0, Date.now() - last.updated);
    let due = performance.now() + (last.seq ? Math.max(0, period - age) : 0);
    const advance = () => {
      if (stopping) return;
      const now = performance.now();
      if (now >= due) {
        try {
          tick();
          due = now - due >= period ? now + period : due + period;
        } catch {
          console.error("Simulator transaction failed, retrying");
          due = performance.now() + Math.min(200, period);
        }
      }
      timer = setTimeout(
        advance,
        Math.max(1, Math.ceil(due - performance.now())),
      );
    };
    advance();
    if (c.NODE_ENV === "production") ops.check();
  }
  function limit(key: string, max: number, ms: number) {
    if (!limits.allow(key, max, ms))
      throw new Problem(429, "Too many requests. Please wait and try again.");
  }
  const guard: RequestHandler = (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new Problem(401, "Please sign in.");
    let payload;
    try {
      payload = jwt.verify(token, c.JWT_SECRET, {
        algorithms: ["HS256"],
        issuer: "krikbuzz",
      });
    } catch {
      throw new Problem(401, "Session expired. Please sign in again.");
    }
    const user =
      typeof payload !== "string" &&
      db.rows<User>(
        "SELECT " + fields + " FROM users WHERE id=?",
        Number(payload.sub),
      )[0];
    if (!user || (user.role === "admin" && user.email !== c.ADMIN_EMAIL))
      throw new Problem(401, "Invalid session.");
    res.locals.user = user;
    next();
  };
  const admin: RequestHandler = (_req, res, next) => {
    if (res.locals.user.role !== "admin")
      throw new Problem(403, "Admins only.");
    next();
  };
  app.disable("x-powered-by");
  app.set("trust proxy", c.TRUST_PROXY_HOPS);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "connect-src": [
            "'self'",
            ...(c.PUBLIC_ORIGIN
              ? [c.PUBLIC_ORIGIN.replace(/^http/, "ws")]
              : ["ws:", "wss:"]),
          ],
          "upgrade-insecure-requests": c.NODE_ENV === "production" ? [] : null,
          "frame-ancestors": ["'none'"],
          "object-src": ["'none'"],
          "form-action": ["'self'"],
          "style-src": ["'self'"],
        },
      },
    }),
  );
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        c.PUBLIC_ORIGIN &&
        req.headers.origin &&
        req.headers.origin !== c.PUBLIC_ORIGIN
      )
        throw new Problem(403, "Unexpected origin.");
      next();
    },
    express.json({ limit: "8kb", inflate: false }),
  );
  function delayed(ageMs: number) {
    return !!timer && ageMs > 3000;
  }
  app.get("/api/health", (_req, res) => {
    if (delayed(Date.now() - db.match().updated))
      throw new Problem(503, "Feed delayed.");
    res.json({ status: "ok" });
  });
  for (const action of ["signup", "login"]) {
    app.post("/api/auth/" + action, async (req, res) => {
      limit(action + req.ip, action === "login" ? 15 : 10, 60000);
      const input =
        action === "signup"
          ? signupBody.parse(req.body)
          : authBody.parse(req.body);
      const { email, password } = input;
      if ("name" in input && typeof input.name === "string") {
        if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password))
          throw new Problem(400, "Use both letters and numbers.");
        const hash = await bcrypt.hash(password, rounds);
        if (res.destroyed) return;
        if (
          !db.run(
            "INSERT INTO users(name,email,hash) VALUES(?,?,?) ON CONFLICT(email) DO NOTHING",
            input.name,
            email,
            hash,
          ).changes
        )
          throw new Problem(409, "Email already registered.");
      }
      if (adminReady && email === c.ADMIN_EMAIL && !(await adminReady))
        throw new Problem(503, "Administrator login unavailable.");
      if (res.destroyed) return;
      const row = db.rows<User & { hash: string }>(
        "SELECT " + fields + ",hash FROM users WHERE email=?",
        email,
      )[0];
      if (
        action === "login" &&
        (!(await bcrypt.compare(password, row?.hash ?? dummy)) ||
          !row ||
          (row.role === "admin" && row.email !== c.ADMIN_EMAIL))
      )
        throw new Problem(401, "Invalid email or password.");
      const user: User = {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
      };
      const token = jwt.sign({}, c.JWT_SECRET, {
        subject: String(user.id),
        issuer: "krikbuzz",
        expiresIn: "12h",
        algorithm: "HS256",
      });
      res.status(action === "signup" ? 201 : 200).json({ token, user });
    });
  }
  app.get("/api/me", guard, (_req, res) => res.json({ user: res.locals.user }));
  const base = "/api/matches/demo";
  app.post(base + "/push", guard, (req, res) => {
    if (!c.VAPID_PUBLIC_KEY) throw new Problem(503, "Push is not configured.");
    limit("push" + res.locals.user.id, 5, 60000);
    const sub = subscription.parse(req.body);
    db.run(
      "INSERT INTO subscriptions VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET userId=excluded.userId,body=excluded.body",
      sub.endpoint,
      res.locals.user.id,
      JSON.stringify(sub),
    );
    res.json({ subscribed: true });
  });
  app.delete(base + "/push", guard, (req, res) => {
    db.run(
      "DELETE FROM subscriptions WHERE endpoint=? AND userId=?",
      endpoint.parse(req.body?.endpoint),
      res.locals.user.id,
    );
    res.json({ subscribed: false });
  });
  app.get("/api/matches", (_req, res) =>
    res.json([
      {
        id: "demo",
        status: "live",
        simulated: true,
        teams: teams.map((t) => t.name),
        ...db.match(),
      },
    ]),
  );
  app.get(base, (_req, res) => {
    const match = db.match();
    const snapshot: Snapshot = {
      match,
      balls: db.balls(Math.max(0, match.seq - 50), match.seq),
      chat: db.chat(),
      leaderboard: db.leaderboard(),
      summaries: db.summaries(),
      moderation: ai.enabled,
      vapid: c.VAPID_PUBLIC_KEY,
    };
    res.json(snapshot);
  });
  app.get(base + "/balls", async (req, res) => {
    limit("replay" + req.ip, 30, 60000);
    const since = cursor(req.query.since ?? "0");
    if (since === null) throw new Problem(400, "Invalid sequence.");
    const end = db.match().seq;
    let last = since;
    res.type("application/json").write('{"balls":[');
    while (last < end && !res.destroyed) {
      const page = db.balls(last, end);
      if (!page.length) {
        res.destroy();
        return;
      }
      const chunk =
        (last > since ? "," : "") + JSON.stringify(page).slice(1, -1);
      last = page[page.length - 1].seq;
      if (!res.write(chunk))
        await new Promise<void>((resolve) => {
          function done() {
            res.off("drain", done);
            res.off("close", done);
            resolve();
          }
          res.once("drain", done);
          res.once("close", done);
        });
      else await new Promise<void>((resolve) => setImmediate(resolve));
    }
    res.end("]}");
  });
  app.get(base + "/history", (req, res) => {
    const before = cursor(req.query.before);
    if (before === null) throw new Problem(400, "Invalid cursor.");
    res.json({ balls: db.balls(Math.max(0, before - 51), before - 1) });
  });
  app.get(base + "/leaderboard", (_req, res) =>
    res.json({ leaderboard: db.leaderboard() }),
  );
  app.get(base + "/predictions", guard, (_req, res) =>
    res.json({
      predictions: db.rows(
        "SELECT cycleId,innings,over,bucket,actual,points FROM predictions WHERE userId=? ORDER BY cycleId DESC,innings DESC,over DESC LIMIT 100",
        res.locals.user.id,
      ),
    }),
  );
  app.post(base + "/predictions", guard, (req, res) => {
    limit("pick" + res.locals.user.id, 60, 60000);
    const pick = db.predict(res.locals.user.id, prediction.parse(req.body));
    hub.publish({ type: "leaderboard", leaderboard: db.leaderboard() });
    res.status(201).json({ prediction: pick });
  });
  app.get(base + "/chat", (_req, res) => res.json({ messages: db.chat() }));
  app.post(base + "/chat", guard, async (req, res) => {
    const user: User = res.locals.user;
    const { text } = z
      .object({ text: z.string().trim().min(1).max(300) })
      .parse(req.body);
    limit("chat" + user.id, 5, 10000);
    await ai.moderate(text);
    if (res.destroyed) return;
    const timestamp = Date.now(),
      id = Number(
        db.run(
          "INSERT INTO chat(userId,text,timestamp) VALUES(?,?,?)",
          user.id,
          text,
          timestamp,
        ).lastInsertRowid,
      );
    const message = { id, name: user.name, text, timestamp };
    hub.publish({ type: "chat", message });
    res.status(201).json({ message });
  });
  app.post(base + "/ask", async (req, res) => {
    limit("ask" + req.ip, 30, 60000);
    const { question } = z
      .object({ question: z.string().trim().min(1).max(250) })
      .parse(req.body);
    res.json(await ai.ask(question));
  });
  app.post(base + "/simulate", guard, admin, (req, res) => {
    limit("tick" + req.ip, 10, 10000);
    const { outcome } = z
      .object({
        outcome: z
          .union([z.literal([0, 1, 2, 3, 4, 6]), z.enum(["Wd", "Nb", "W"])])
          .optional(),
      })
      .parse(req.body ?? {});
    res.json({ ball: tick(outcome) });
  });
  app.get(base + "/admin", guard, admin, (_req, res) => {
    const metrics = ops.metrics();
    res.json({
      ...metrics,
      running: !!timer,
      active: ai.active,
      enabled: ai.enabled,
      health: delayed(metrics.ageMs) ? "delayed" : "ok",
    });
  });
  app.use("/api", () => {
    throw new Problem(404, "Resource not found.");
  });
  app.use(
    (req, _res, next) => {
      if (
        !/^\/(?:index\.html|sw\.js|icon(?:192|512)\.png|manifest\.webmanifest|mark\.svg|stadium\.jpg|assets\/[\w-]+\.(?:css|woff2|js))?$/.test(
          req.path,
        )
      )
        throw new Problem(404, "Resource not found.");
      next();
    },
    express.static("dist", { dotfiles: "deny" }),
  );
  const error: ErrorRequestHandler = (err, _req, res, _next) => {
    if (res.headersSent) {
      _next(err);
      return;
    }
    if (err instanceof Problem)
      res.status(err.status).json({ error: err.message });
    else if (err instanceof z.ZodError || err.status === 400)
      res.status(400).json({ error: "Check your input and try again." });
    else if (err.status === 413)
      res.status(413).json({ error: "Body too large." });
    else if (err.status === 415)
      res.status(415).json({ error: "Unsupported encoding." });
    else {
      console.error("Request failed", err.code ?? "internal");
      res.status(500).json({ error: "Service unavailable." });
    }
  };
  app.use(error);
  return {
    app,
    server,
    db,
    hub,
    ai,
    ops,
    tick,
    start,
    async close() {
      stopping = true;
      clearTimeout(timer);
      clearInterval(maintenance);
      clearInterval(work);
      ai.close();
      push.close();
      hub.close();
      if (server.listening) {
        // The simulator has stopped. An unfinished upload or a blocked replay
        // must not hold the exclusive ledger until the HTTP request timeout.
        const drained = new Promise<void>((resolve) =>
          server.close(() => resolve()),
        );
        const cutoff = setTimeout(() => server.closeAllConnections(), 250);
        await drained.finally(() => clearTimeout(cutoff));
      }
      await ops.close();
      db.db.close();
    },
  };
}
