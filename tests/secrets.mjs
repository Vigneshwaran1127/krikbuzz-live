import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";
function git(...args) {
  return execFileSync("git", args, { maxBuffer: 32000000 }).toString();
}
const secrets = Object.entries(
  existsSync(".env") ? parse(readFileSync(".env")) : {},
)
  .filter(
    ([name, value]) =>
      value && /API_KEY|SECRET|PASSWORD|PRIVATE_KEY|TOKEN/.test(name),
  )
  .map(([, v]) => v);
const files = git("ls-files").split("\n");
if (
  files.some((f) =>
    /^(.+\/)?(\.env(?!\.example)|.*\.(sqlite|key|pem)$)/.test(f),
  )
)
  throw Error("Unexpected private path");
const contents =
  git("log", "--all", "-p", "--format=") + "\n" + git("diff", "--cached");
if (
  secrets.some((v) => contents.includes(v)) ||
  /(?:AIza[\w-]{35}|AQ\.[\w.-]{30,}|gh[pousr]_[a-zA-Z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(
    contents,
  )
)
  throw Error("Possible secret detected");
console.log(
  "No configured secret or recognized credential pattern in local text history and index.",
);
