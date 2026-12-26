import { createApp } from "../server/app.js";
import { config } from "../server/config.js";
const service = createApp(
  config({
    DB_FILE: ":memory:",
    NODE_ENV: "test",
    OVERS: "20",
    TICK_MS: "1500",
    AI_RPM: "12",
  }),
  {
    async generate(prompt) {
      if (prompt.startsWith("Classify"))
        return { allowed: true, reason: "safe" };
      if (prompt.startsWith("Select")) return { indices: [0, 1, 2] };
      if (prompt.startsWith("Write"))
        return { line: "BAT scores four runs off BOWL." };
      return { style: "direct", support: -1 };
    },
  },
);
for (let i = 0; i < 50; i++)
  service.db.tick(([0, 1, 2, 4, 6, 0, 1, 0, 2, 1, "W", 0] as const)[i % 12]);
service.server.listen(4318, "127.0.0.1", () => service.start());
