import test from "node:test";
import assert from "node:assert/strict";

// api/sheriff-points.js and cloudflare/worker.js import this function. It was
// declared without `export`, so the bundled Worker received `undefined` and every
// board refresh ("publish_board", award, void, daily cron) threw a TypeError.
test("the Sheriff points board refresher is exported for the API and the cron", async () => {
  const module = await import("../cloudflare/sheriff-points-live-sync.mjs");
  assert.equal(typeof module.refreshSheriffPointsBoard, "function");
  const api = await import("../api/sheriff-points.js");
  assert.equal(typeof api.default, "function");
});
