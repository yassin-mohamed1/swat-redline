import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("production deployment is configured for Cloudflare", async () => {
  const wrangler = await readFile(new URL("../wrangler.toml", import.meta.url), "utf8");
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const workflow = await readFile(new URL("../.github/workflows/cloudflare-deploy.yml", import.meta.url), "utf8");
  const assetPrep = await readFile(new URL("../scripts/prepare-cloudflare-assets.mjs", import.meta.url), "utf8");
  assert.match(wrangler, /name = "swat-redline"/);
  assert.match(wrangler, /main = "cloudflare\/worker.js"/);
  assert.match(wrangler, /binding = "ASSETS"/);
  assert.match(workflow, /wrangler@4 deploy/);
  assert.match(workflow, /CLOUDFLARE_API_TOKEN/);
  assert.match(readme, /Cloudflare Worker/);
  assert.ok(assetPrep.includes("unit-operator-template.png"));
  assert.ok(assetPrep.includes("await fetch(templateUrl"));
  assert.ok(assetPrep.includes("image/png"));
  assert.ok(!assetPrep.includes('["redline-operator-template.png", "unit-operator-template.png"]'));
});

test("Cloudflare OAuth callback is based on SITE_URL", async () => {
  const auth = await readFile(new URL("../api/auth/discord.js", import.meta.url), "utf8");
  assert.match(auth, /process\.env\.SITE_URL/);
  assert.match(auth, /\/api\/auth\/discord/);
  assert.doesNotMatch(auth, /DISCORD_REDIRECT_URI/);
});
