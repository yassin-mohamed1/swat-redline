import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";

function capture(args, cwd = process.cwd()) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

function run(args) {
  const result = spawnSync("git", args, {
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

const branch = capture(["branch", "--show-current"]);
if (branch !== "main") {
  throw new Error(`Production promotion blocked: current branch is '${branch || "detached HEAD"}', not 'main'.`);
}

const localChanges = capture(["status", "--porcelain", "--untracked-files=all"]);
if (localChanges) {
  throw new Error("Production promotion blocked: this checkout has uncommitted changes.");
}

run(["fetch", "origin", "main"]);
const head = capture(["rev-parse", "HEAD"]);
const originMain = capture(["rev-parse", "origin/main"]);
if (head !== originMain) {
  throw new Error("Production promotion blocked: this checkout is not the latest origin/main.");
}

const currentPath = normalizedPath(process.cwd());
const worktrees = capture(["worktree", "list", "--porcelain"])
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
  try {
    const changes = capture(["status", "--porcelain", "--untracked-files=all"], worktree.worktree);
    const commitsOutsideMain = Number(capture(
      ["rev-list", "--count", "origin/main..HEAD"],
      worktree.worktree
    ));
    if (changes || commitsOutsideMain > 0) {
      const reasons = [];
      if (changes) reasons.push("uncommitted changes");
      if (commitsOutsideMain > 0) reasons.push(`${commitsOutsideMain} commit(s) not on origin/main`);
      conflicts.push(`${worktree.worktree} (${reasons.join(", ")})`);
    }
  } catch {
    conflicts.push(`${worktree.worktree} (could not inspect safely)`);
  }
}

if (conflicts.length) {
  throw new Error(
    "Production promotion blocked: another local checkout contains work not included in origin/main.\n" +
    conflicts.map((item) => `- ${item}`).join("\n") +
    "\nPreserve and merge the intended work to main before promoting production."
  );
}

const remoteProduction = capture(["ls-remote", "--heads", "origin", "refs/heads/production"]);
if (remoteProduction) {
  run(["fetch", "origin", "production"]);
  const fetchedProduction = capture(["rev-parse", "origin/production"]);
  const remoteProductionHead = remoteProduction.split(/\s+/)[0];
  if (fetchedProduction !== remoteProductionHead) {
    throw new Error("Production promotion blocked: the remote production branch changed during inspection.");
  }
  const ancestor = spawnSync("git", ["merge-base", "--is-ancestor", "origin/production", "origin/main"], {
    cwd: process.cwd(),
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  if (ancestor.error) throw ancestor.error;
  if (ancestor.status !== 0) {
    throw new Error("Production promotion blocked: origin/main does not contain the current production release.");
  }
}

console.log(`Promoting ${head} to the guarded production branch.`);
run(["push", "origin", "HEAD:refs/heads/production"]);
