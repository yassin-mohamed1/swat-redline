import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";

function capture(command, args, cwd = process.cwd()) {
  return execFileSync(command, args, {
    cwd,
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

function normalizedPath(value) {
  return path.resolve(value).replace(/[\\/]+$/, "").toLowerCase();
}

const branch = capture("git", ["branch", "--show-current"]);
if (branch !== "main") {
  throw new Error(
    `Cloudflare production deploy blocked: current branch is '${branch || "detached HEAD"}', not 'main'. ` +
    "Merge the intended changes to the latest main before deploying."
  );
}

run("git", ["fetch", "origin", "main"]);
const head = capture("git", ["rev-parse", "HEAD"]);
const originMain = capture("git", ["rev-parse", "origin/main"]);
if (head !== originMain) {
  throw new Error(
    "Cloudflare production deploy blocked: local main is not the latest origin/main. Pull the latest main and retry."
  );
}

const currentPath = normalizedPath(process.cwd());
const worktrees = capture("git", ["worktree", "list", "--porcelain"])
  .split(/\r?\n\r?\n/)
  .map((block) => {
    const entry = {};
    for (const line of block.split(/\r?\n/)) {
      const splitAt = line.indexOf(" ");
      if (splitAt < 0) continue;
      entry[line.slice(0, splitAt)] = line.slice(splitAt + 1);
    }
    return entry;
  })
  .filter((entry) => entry.worktree && normalizedPath(entry.worktree) !== currentPath);

const conflicts = [];
for (const worktree of worktrees) {
  let changes;
  let commitsOutsideMain;
  try {
    changes = capture("git", ["status", "--porcelain", "--untracked-files=all"], worktree.worktree);
    commitsOutsideMain = Number(capture(
      "git",
      ["rev-list", "--count", "origin/main..HEAD"],
      worktree.worktree
    ));
  } catch (error) {
    conflicts.push(`${worktree.worktree} (could not inspect safely)`);
    continue;
  }

  if (changes || commitsOutsideMain > 0) {
    const reasons = [];
    if (changes) reasons.push("uncommitted changes");
    if (commitsOutsideMain > 0) reasons.push(`${commitsOutsideMain} commit(s) not on origin/main`);
    conflicts.push(`${worktree.worktree} (${reasons.join(", ")})`);
  }
}

if (conflicts.length) {
  throw new Error(
    "Cloudflare production deploy blocked: another local checkout has work that is not included in origin/main.\n" +
    conflicts.map((item) => `- ${item}`).join("\n") +
    "\nReview and preserve that work, then merge the intended changes to main before deploying."
  );
}

const localChanges = capture("git", ["status", "--porcelain", "--untracked-files=all"]);
if (localChanges) {
  throw new Error(
    "Cloudflare production deploy blocked: the working tree has uncommitted changes. " +
    "Commit the intended changes first."
  );
}

run("npm", ["run", "build:cloudflare"]);
run("npm", ["exec", "--", "wrangler", "deploy"]);
