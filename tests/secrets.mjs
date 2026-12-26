import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { parse } from "dotenv";
function git(...args) {
  return execFileSync("git", args, { maxBuffer: 128 * 1024 * 1024 });
}
if (git("rev-parse", "--is-shallow-repository").toString().trim() !== "false")
  throw Error("Fetch complete Git history before scanning");
const secrets = readdirSync(".")
  .filter((f) => /^\.env(?:\.|$)/.test(f) && f !== ".env.example")
  .flatMap((file) =>
    Object.entries(parse(readFileSync(file)))
      .filter(
        ([k, v]) =>
          v &&
          /(API_KEY|SECRET|PASSWORD|PRIVATE_KEY|TOKEN|DATABASE_URL)/.test(k),
      )
      .map(([, v]) => v),
  );
const patterns = [
  /(?:AIza[\w-]{35}|AQ\.[\w.-]{30,}|gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16}|-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----)/,
  /(?:^|\n)\s*(?:export\s+)?(?:GEMINI_API_KEY|JWT_SECRET|ADMIN_PASSWORD|VAPID_PRIVATE_KEY|AWS_SECRET_ACCESS_KEY)[ \t]*=[ \t]*["']?[a-z0-9_./+=!-]{8,}/i,
  /(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql):\/\/[^/\s:]+:[^\s@/]+@/i,
  /\beyJ[\w-]+\.[\w-]{12,}\.[\w-]{20,}\b/,
];
function scan(buf, label) {
  const s = buf.toString("utf8");
  if (
    secrets.some((secret) => buf.includes(secret)) ||
    patterns.some((p) => p.test(s))
  )
    throw Error("Possible credential in " + label + " (redacted)");
}
const paths = git("ls-files", "-z")
  .toString()
  .split("\0")
  .concat(
    git("log", "--all", "--name-only", "--format=", "-z")
      .toString()
      .split("\0"),
  );
if (
  paths.some((f) =>
    /(?:^|\/)(?:\.env(?!\.example$).*|.*\.(?:sqlite(?:-wal|-shm)?|pem|key|db))$/i.test(
      f,
    ),
  )
)
  throw Error("Private filename detected in index or history");
// Read raw bytes to cover binary blobs, merged trees, tags and unreachable local objects.
const batch = git("cat-file", "--batch", "--batch-all-objects");
let offset = 0,
  objects = 0;
while (offset < batch.length) {
  const end = batch.indexOf(10, offset);
  if (end < 0) throw Error("Incomplete git object header");
  const [id, type, size] = batch.subarray(offset, end).toString().split(" ");
  const stop = end + 1 + Number(size);
  if (!Number.isSafeInteger(stop) || stop >= batch.length)
    throw Error("Incomplete git object");
  scan(batch.subarray(end + 1, stop), type + " " + id.slice(0, 12));
  objects++;
  offset = stop + 1;
}
scan(git("diff", "--cached"), "staged changes");
if (existsSync("dist"))
  for (const file of readdirSync("dist", { recursive: true }))
    if (/\.(html|css|js|map|json)$/.test(file))
      scan(readFileSync("dist/" + file), "public build");
console.log(
  "No known secret or configured signature detected in",
  objects,
  "Git objects, index and available build files.",
);
