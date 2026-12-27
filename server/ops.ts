import { backup } from "node:sqlite";
import {
  existsSync,
  statSync,
  statfsSync,
  mkdirSync,
  renameSync,
  chmodSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { Store } from "./store.js";
import { tickPeriod, type Config } from "./config.js";
import type { Intelligence } from "./ai.js";

// Keep a single private, replaceable snapshot next to the ledger. The previous
// copy remains available until SQLite has finished writing the new one.
export function operations(
  c: Config,
  store: Store,
  ai: Intelligence,
  clients: () => number,
) {
  const file = c.DB_FILE,
    folder = dirname(file),
    copies = join(folder, "backups");
  const snapshot = join(copies, "latest.sqlite");
  const persistent = file !== ":memory:";
  let pending: Promise<void> | undefined;
  let lastFailure = 0;
  function storage() {
    if (!persistent) return null;
    const fs = statfsSync(folder);
    return {
      bytes: statSync(file).size,
      wal: existsSync(file + "-wal") ? statSync(file + "-wal").size : 0,
      freeBytes: fs.bavail * fs.bsize,
      backupAt: existsSync(snapshot) ? statSync(snapshot).mtimeMs : null,
      backupActive: !!pending,
      lastFailure,
    };
  }
  function metrics() {
    const m = store.match();
    return {
      cycleId: m.cycleId,
      seq: m.seq,
      configuredTickMs: c.TICK_MS,
      tickMs: tickPeriod(c),
      ageMs: Date.now() - m.updated,
      clients: clients(),
      uptime: Math.round(process.uptime()),
      rss: process.memoryUsage().rss,
      cpu: process.cpuUsage(),
      storage: storage(),
      quota: ai.usage(),
      limits: { minute: c.AI_RPM, day: c.AI_DAILY },
      cooldownMs: Math.max(ai.cooldown - Date.now(), 0),
      failures: ai.failures,
      commentaryFailures: ai.commentaryFailures,
      pending: store.rows<{ n: number }>(
        "SELECT count(*) AS n FROM balls WHERE pending=1",
      )[0].n,
    };
  }
  async function copy() {
    const disk = storage();
    if (!disk || disk.freeBytes < disk.bytes + disk.wal + 128 * 1024 * 1024)
      throw Error("Backup requires sufficient durable space");
    mkdirSync(copies, { recursive: true, mode: 0o700 });
    const part = join(copies, "next.sqlite");
    await backup(store.db, part, { rate: 128 });
    chmodSync(part, 0o600);
    renameSync(part, snapshot);
    lastFailure = 0;
  }
  function save() {
    pending ??= copy()
      .catch((err) => {
        lastFailure = Date.now();
        throw err;
      })
      .finally(() => {
        pending = undefined;
      });
    return pending;
  }
  function check() {
    try {
      const sample = metrics();
      console.log("Service metrics", JSON.stringify(sample));
      if (sample.storage) {
        const { freeBytes, backupAt, bytes } = sample.storage;
        if (freeBytes < Math.max(bytes + 256 * 1024 * 1024, 512 * 1024 * 1024))
          console.warn("Storage headroom low");
        if (
          c.BACKUP_HOURS &&
          (!backupAt || Date.now() - backupAt >= c.BACKUP_HOURS * 3600000)
        )
          void save().catch(() =>
            console.warn("Snapshot failed. Check permissions and free space."),
          );
      }
      if (sample.quota.day >= c.AI_DAILY * 0.8)
        console.warn("AI rolling budget over 80%");
    } catch {
      console.error("Service metrics unavailable");
    }
  }
  const timer =
    c.NODE_ENV === "production"
      ? setInterval(check, 15 * 60 * 1000)
      : undefined;
  return {
    save,
    metrics,
    check,
    async close() {
      clearInterval(timer);
      if (pending)
        await pending.catch(() => console.warn("Snapshot failed at shutdown"));
    },
  };
}
