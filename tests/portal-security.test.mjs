import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("portal logout saves pending shared changes before removing browser caches", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const start = html.indexOf("async function logoutFromPortal()");
  const end = html.indexOf("\nfunction toast(", start);
  assert.ok(start >= 0 && end > start);
  const handler = html.slice(start, end);
  assert.match(handler, /sharedSyncReady/);
  assert.match(handler, /sharedSyncBusy/);
  assert.match(handler, /sharedWriteConflict/);
  assert.match(handler, /await pushSharedState\(\)/);
  assert.ok(handler.indexOf("await pushSharedState()") < handler.indexOf("fetch('/api/auth/logout'"));
  assert.ok(handler.indexOf("if(!response.ok)") < handler.indexOf("localStorage.removeItem"));
  assert.match(handler, /key\.startsWith\('redline_'\)/);
  assert.match(handler, /key!=='redline_cleanup_v3'/);
});

test("portal body uses a font family that is actually loaded by the page", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /family=Tajawal/);
  assert.match(html, /font-family:'Tajawal',Tahoma,Arial,sans-serif/);
  assert.doesNotMatch(html, /font-family:'IBM Plex Sans Arabic'/);
});
