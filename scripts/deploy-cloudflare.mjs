import { execFileSync, spawnSync } from "node:child_process";

function capture(command, args) {
  return execFileSync(command, args, {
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

const allowWorktreeDeploy = process.env.SWAT_ALLOW_CLOUDFLARE_DEPLOY_FROM_WORKTREE === "1";

if (!allowWorktreeDeploy) {
  const branch = capture("git", ["branch", "--show-current"]);
  if (branch !== "main") {
    throw new Error(
      `Cloudflare production deploy blocked: current branch is '${branch || "detached HEAD"}', not 'main'. ` +
      "Merge the intended changes to main first, or set SWAT_ALLOW_CLOUDFLARE_DEPLOY_FROM_WORKTREE=1 for an intentional override."
    );
  }

  const localChanges = capture("git", ["status", "--porcelain", "--untracked-files=all"]);
  if (localChanges) {
    throw new Error(
      "Cloudflare production deploy blocked: the working tree has uncommitted changes. " +
      "Commit the intended changes first, or set SWAT_ALLOW_CLOUDFLARE_DEPLOY_FROM_WORKTREE=1 for an intentional override."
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
}

run("npm", ["run", "build:cloudflare"]);
run("npm", ["exec", "--", "wrangler", "deploy"]);
