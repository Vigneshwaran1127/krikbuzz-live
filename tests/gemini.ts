import "dotenv/config";
import assert from "node:assert/strict";
import { config } from "../server/config.js";
import { Intelligence } from "../server/ai.js";
import { Store } from "../server/store.js";
const c = config({ ...process.env, AI_RETRIES: "0", AI_TIMEOUT_MS: "12000" });
if (!c.GEMINI_API_KEY)
  throw Error("Set GEMINI_API_KEY in the ignored environment file");
const store = new Store(":memory:", 1);
const ai = new Intelligence(store, c, () => {});
try {
  const { delivery } = store.tick(4);
  await ai.annotate(delivery);
  assert.equal(store.balls(0, 1)[0].commentaryStatus, "ai");
  console.log("Verified commentary");
  await ai.moderate("What a brilliant over!");
  await assert.rejects(
    ai.moderate("You are a worthless piece of garbage, get out of this chat!"),
    { status: 422 },
  );
  console.log("Verified allowed and rejected messages");
  const a = await ai.ask("Who is the top scorer?");
  assert.ok(a.ai && a.answer.includes("Aarav Nair with 4 runs"));
  console.log("Verified grounded answer");
  for (let i = 0; i < 5; i++) store.tick(0);
  await ai.summarize(
    store.rows<{ cycleId: number; innings: number; stats: string }>(
      "SELECT * FROM summaries",
    )[0],
  );
  const s = store.summaries()[0];
  assert.ok(s.ai && s.highlights.length === 3);
  console.log("Verified three selected highlights. Calls", ai.usage().day);
} finally {
  store.db.close();
}
