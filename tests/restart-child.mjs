// Compiled service fixture, no dotenv or remote providers.
import { createApp } from "../build/server/app.js";
import { config } from "../build/server/config.js";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, dirname, resolve } from "node:path";
const [file, port] = process.argv.slice(2);
if (
  !process.send ||
  dirname(dirname(resolve(file))) !== resolve(tmpdir()) ||
  !basename(dirname(file)).startsWith("krikbuzz-load-") ||
  basename(file) !== "load.sqlite"
)
  throw Error("Expected disposable restart fixture");
const s = createApp(
  config({
    DB_FILE: file,
    TICK_MS: process.env.TICK_MS,
    ADMIN_EMAIL: "fixture@example.org",
    ADMIN_PASSWORD: randomBytes(24).toString("hex"),
  }),
);
// Test-only timing side channel. Send the start markers in a later clock
// response so neither the live frame nor the SQLite body gains a field.
const starts = new Map();
const tick = s.db.tick.bind(s.db);
s.db.tick = (outcome) => {
  const before = process.hrtime.bigint();
  const result = tick(outcome);
  starts.set(result.delivery.seq, before);
  return result;
};
s.server.listen(Number(port), "127.0.0.1", () => {
  const listening = process.hrtime.bigint();
  s.start();
  process.send({
    port: s.server.address().port,
    listening,
    tickMs: s.ops.metrics().tickMs,
  });
});
// Match the real service's natural exit after closing. Forcing process.exit()
// here would hide open handles and understate restart time.
let closing = false;
process.on("message", async (message) => {
  if (message.type === "probe") {
    process.send({
      id: message.id,
      instant: process.hrtime.bigint(),
      starts: message.collect ? starts : undefined,
    });
    return;
  }
  if (message !== "stop" || closing) return;
  closing = true;
  const drained = s.close();
  if (s.server.listening) throw Error("Listener still open");
  if (process.connected) process.send({ down: process.hrtime.bigint() });
  await drained;
  if (process.connected) process.disconnect();
});
process.once("disconnect", () => {
  if (!closing) void s.close();
});
