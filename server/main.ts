import "dotenv/config";
import { config } from "./config.js";
import { createApp } from "./app.js";
try {
  const settings = config(process.env);
  const service = createApp(settings);
  service.server.listen(settings.PORT, "0.0.0.0", () => {
    service.start();
    console.log(
      "Krikbuzz Live listening on",
      settings.PORT,
      "· Gemini",
      service.ai.enabled ? "configured" : "offline",
    );
  });
  let stopping = false;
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
