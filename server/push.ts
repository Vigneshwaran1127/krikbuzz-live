import * as webpush from "web-push";
import { z } from "zod";
import type { Ball } from "../shared/game.js";
import type { Store } from "./store.js";
import type { Config } from "./config.js";
export const endpoint = z
  .string()
  .url()
  .max(2048)
  .refine((value) => {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      [
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
      ].includes(u.hostname)
    );
  });
export const subscription = z.object({
  endpoint,
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}={0,2}$/),
    p256dh: z.string().regex(/^[\w-]{87}=?$/),
  }),
});
export function notifier(
  db: Store,
  c: Config,
  send = webpush.sendNotification,
) {
  const enabled = Boolean(c.VAPID_PUBLIC_KEY);
  if (enabled)
    webpush.setVapidDetails(
      c.VAPID_SUBJECT,
      c.VAPID_PUBLIC_KEY,
      c.VAPID_PRIVATE_KEY,
    );
  let closed = false;
  async function notify(ball: Ball) {
    if (!enabled || closed || !ball.isWicket) return;
    const payload = JSON.stringify({
      seq: ball.seq,
      body:
        ball.batsman +
        " bowled by " +
        ball.bowler +
        " · " +
        ball.totalRuns +
        "/" +
        ball.totalWickets,
    });
    let after = "";
    while (!closed) {
      const batch = db.read<webpush.PushSubscription>(
        "SELECT body FROM subscriptions WHERE endpoint>? ORDER BY endpoint LIMIT 8",
        after,
      );
      if (!batch.length) return;
      after = batch[batch.length - 1].endpoint;
      await Promise.all(
        batch.map(async (sub) => {
          try {
            await send(sub, payload, { TTL: 60, timeout: 5000 });
          } catch (err) {
            if (closed) return;
            if (
              err instanceof webpush.WebPushError &&
              [404, 410].includes(err.statusCode)
            )
              db.run(
                "DELETE FROM subscriptions WHERE endpoint=?",
                sub.endpoint,
              );
            else console.warn("Wicket notification failed");
          }
        }),
      );
    }
  }
  return {
    notify,
    close() {
      closed = true;
    },
  };
}
