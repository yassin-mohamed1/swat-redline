import { execFileSync, spawnSync } from "node:child_process";

function capture(args) {
  return execFileSync("git", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.WORKERS_CI !== "1") {
  throw new Error(
    "Cloudflare production deploy blocked: production deploys must come from the guarded production branch. " +
    "Use 'npm run promote:production' from a clean, current main checkout."
  );
}

const branch = process.env.WORKERS_CI_BRANCH || "";
if (branch !== "production") {
  throw new Error(
    `Cloudflare production deploy blocked: Workers Builds selected '${branch || "unknown"}', not the production branch.`
  );
}

const buildCommit = (process.env.WORKERS_CI_COMMIT_SHA || "").toLowerCase();
if (!/^[0-9a-f]{40}$/.test(buildCommit)) {
  throw new Error("Cloudflare production deploy blocked: Workers Builds did not provide a valid commit SHA.");
}

const localChanges = capture(["status", "--porcelain", "--untracked-files=all"]);
if (localChanges) {
  throw new Error("Cloudflare production deploy blocked: the checked-out source contains uncommitted changes.");
}

run("git", ["fetch", "origin", "production"]);
const head = capture(["rev-parse", "HEAD"]);
const originProduction = capture(["rev-parse", "origin/production"]);
if (head !== buildCommit || head !== originProduction) {
  throw new Error(
    "Cloudflare production deploy blocked: the build commit does not match the current production branch head."
  );
}

run("npm", ["exec", "--", "wrangler", "deploy"]);
