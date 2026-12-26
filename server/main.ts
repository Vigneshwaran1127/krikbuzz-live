import "dotenv/config";
import { config } from "./config.js";
import { createApp } from "./app.js";
try {
  process.umask(0o077);
  const settings = config(process.env);
  const service = createApp(settings);
  service.server.listen(
    settings.PORT,
    settings.BIND_HOST ??
      (settings.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),
    () => {
      service.start();
      console.log(
        "Krikbuzz Live listening on",
        settings.PORT,
        "· Gemini",
        service.ai.enabled ? "configured" : "offline",
      );
    },
  );
  let stopping = false;
  if (process.platform !== "win32")
    process.on("SIGUSR2", () => {
      if (!stopping)
        void service.ops
          .save()
          .then(() => console.log("Snapshot complete"))
          .catch(() => console.error("Snapshot failed"));
    });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, async () => {
      if (stopping) return;
      stopping = true;
      await service.close();
    });
} catch (error) {
  console.error(
    "Startup failed. Verify environment, database path and exclusive ownership.",
    error instanceof Error ? error.name : "",
  );
  process.exitCode = 1;
}
