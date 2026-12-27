import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import * as webpush from "web-push";
import { randomBytes } from "node:crypto";
import { config } from "../server/config.js";
import { createApp } from "../server/app.js";
import { notifier } from "../server/push.js";
import { Store } from "../server/store.js";
const keys = webpush.generateVAPIDKeys();
const cfg = config({
  DB_FILE: ":memory:",
  NODE_ENV: "test",
  VAPID_PUBLIC_KEY: keys.publicKey,
  VAPID_PRIVATE_KEY: keys.privateKey,
  VAPID_SUBJECT: "mailto:test@example.org",
});
const sub = {
  endpoint: "https://fcm.googleapis.com/fcm/send/test",
  keys: { auth: randomBytes(16).toString("base64url"), p256dh: keys.publicKey },
};
test("requires authorization, accepts validated push subscriptions and removes them", async (t) => {
  const app = createApp(cfg);
  t.after(() => app.close());
  const api = request(app.app),
    url = "/api/matches/demo/push";
  const r = await api.post("/api/auth/signup").send({
    name: "Fan",
    email: "test@example.org",
    password: "Test" + randomBytes(10).toString("hex") + "2",
  });
  const auth = "Bearer " + r.body.token;
  await api.post(url).send(sub).expect(401);
  await api
    .post(url)
    .set("Authorization", auth)
    .send({ ...sub, endpoint: "https://localhost/internal" })
    .expect(400);
  await api.post(url).set("Authorization", auth).send(sub).expect(200);
  assert.equal(app.db.rows("SELECT * FROM subscriptions").length, 1);
  await api.delete(url).set("Authorization", auth).send(sub).expect(200);
  assert.equal(app.db.rows("SELECT * FROM subscriptions").length, 0);
});
test("only wickets trigger a mock push and expired endpoints are cleaned up", async (t) => {
  const db = new Store(":memory:", 1);
  t.after(() => db.db.close());

  db.run(
    "INSERT INTO subscriptions(endpoint,body) VALUES (?,?)",
    sub.endpoint,
    JSON.stringify(sub),
  );
  const send = t.mock.fn(
    async (
      _subscription: webpush.PushSubscription,
      payload?: string | Buffer | null,
    ) => {
      assert.deepEqual(JSON.parse(String(payload)), {
        seq: 2,
        body: "Dev Menon bowled by Adil Gill · 1/1",
      });
      throw new webpush.WebPushError("gone", 410, {}, "expired", sub.endpoint);
    },
  );
  const push = notifier(db, cfg, send);
  await push.notify(db.tick(1).delivery);
  assert.equal(send.mock.callCount(), 0);
  await push.notify(db.tick("W").delivery);
  assert.equal(send.mock.callCount(), 1);
  assert.equal(db.rows("SELECT * FROM subscriptions").length, 0);
});
