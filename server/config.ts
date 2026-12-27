import { z } from "zod";
import { randomBytes } from "node:crypto";
import { resolve, relative, isAbsolute } from "node:path";
const int = (min: number, max: number, value: number) =>
  z.coerce.number().int().min(min).max(max).default(value);
export function config(env: NodeJS.ProcessEnv) {
  const c = z
    .object({
      NODE_ENV: z
        .enum(["development", "production", "test"])
        .default("development"),
      PORT: int(1, 65535, 3000),
      BIND_HOST: z.enum(["127.0.0.1", "0.0.0.0"]).optional(),
      TICK_MS: int(200, 3000, 1800),
      OVERS: int(1, 20, 20),
      DB_FILE: z.string().min(1).default("data/krikbuzz.sqlite"),
      BACKUP_HOURS: int(0, 168, 24),
      JWT_SECRET: z.string().default(""),
      ADMIN_EMAIL: z.string().trim().toLowerCase().default(""),
      ADMIN_PASSWORD: z.string().default(""),
      PUBLIC_ORIGIN: z.string().default(""),
      TRUST_PROXY_HOPS: int(0, 3, 0),
      GEMINI_API_KEY: z.string().default(""),
      GEMINI_MODEL: z
        .literal("gemini-3.1-flash-lite")
        .default("gemini-3.1-flash-lite"),
      AI_TIMEOUT_MS: int(500, 15000, 5500),
      AI_RETRIES: int(0, 3, 1),
      AI_RPM: int(1, 12, 10),
      AI_DAILY: int(1, 450, 400),
      VAPID_PUBLIC_KEY: z.string().default(""),
      VAPID_PRIVATE_KEY: z.string().default(""),
      VAPID_SUBJECT: z.string().default(""),
    })
    .parse(env);
  if (
    c.NODE_ENV === "production" &&
    (!c.JWT_SECRET ||
      c.DB_FILE === ":memory:" ||
      !c.PUBLIC_ORIGIN.startsWith("https://"))
  )
    throw Error("Set a production secret, HTTPS origin and persistent file");
  if (c.PUBLIC_ORIGIN && new URL(c.PUBLIC_ORIGIN).origin !== c.PUBLIC_ORIGIN)
    throw Error("Origin must exclude paths");
  if (c.DB_FILE !== ":memory:") {
    for (const webRoot of ["public", "dist"]) {
      const path = relative(resolve(webRoot), resolve(c.DB_FILE));
      if (!isAbsolute(path) && !path.startsWith(".."))
        throw Error("Keep SQLite outside served directories");
    }
  }
  if (!c.JWT_SECRET) c.JWT_SECRET = randomBytes(48).toString("hex");
  if (
    c.NODE_ENV === "production" &&
    (new Set(c.JWT_SECRET).size < 12 ||
      c.JWT_SECRET === c.GEMINI_API_KEY ||
      c.JWT_SECRET === c.ADMIN_PASSWORD)
  )
    throw Error("Generate an independent random JWT secret");
  if (c.JWT_SECRET.length < 32) throw Error("Secret too short");
  if (
    (c.ADMIN_EMAIL || c.ADMIN_PASSWORD) &&
    (!z.email().safeParse(c.ADMIN_EMAIL).success ||
      c.ADMIN_PASSWORD.length < 14 ||
      Buffer.byteLength(c.ADMIN_PASSWORD) > 72)
  )
    throw Error("Check admin settings");
  if (
    [c.VAPID_PUBLIC_KEY, c.VAPID_PRIVATE_KEY, c.VAPID_SUBJECT].filter(Boolean)
      .length % 3
  )
    throw Error("Incomplete push configuration");
  return c;
}
export type Config = ReturnType<typeof config>;
export const tickPeriod = (settings: Config) =>
  Math.min(settings.TICK_MS, 2500);
