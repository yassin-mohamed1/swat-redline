import assert from "node:assert/strict";
import test from "node:test";
import worker from "../cloudflare/worker.js";
import { syncProcessEnvironment } from "../cloudflare/worker-env.js";

test("Worker request bindings replace stale Node-style environment values", () => {
  const target = { SUPABASE_SERVICE_ROLE_KEY: "stale-value", KEEP: "unchanged" };
  const bindings = {
    SUPABASE_SERVICE_ROLE_KEY: "current-test-value",
    SUPABASE_URL: "https://example.supabase.co",
    ASSETS: { fetch() {} },
    KEEP: undefined
  };

  const result = syncProcessEnvironment(bindings, target);

  assert.equal(result, target);
  assert.equal(target.SUPABASE_SERVICE_ROLE_KEY, "current-test-value");
  assert.equal(target.SUPABASE_URL, "https://example.supabase.co");
  assert.equal(target.ASSETS, undefined);
  assert.equal(target.KEEP, "unchanged");
});

test("missing bindings are safe", () => {
  const target = { EXISTING: "value" };
  assert.equal(syncProcessEnvironment(undefined, target), target);
  assert.deepEqual(target, { EXISTING: "value" });
});

test("Worker fetch copies runtime bindings before resolving API routes", async () => {
  const name = "REDLINE_WORKER_ENV_TEST";
  const previous = process.env[name];
  try {
    const response = await worker.fetch(
      new Request("https://portal.example/api/not-a-route"),
      { [name]: "request-binding" }
    );

    assert.equal(response.status, 404);
    assert.equal(process.env[name], "request-binding");
  } finally {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  }
});

test("Worker serves favicon requests from the canonical logo asset", async () => {
  let requestedPath = "";
  const response = await worker.fetch(
    new Request("https://portal.example/favicon.ico"),
    {
      ASSETS: {
        async fetch(request) {
          requestedPath = new URL(request.url).pathname;
          return new Response("<svg/>", {
            headers: { "content-type": "image/svg+xml" }
          });
        }
      }
    }
  );

  assert.equal(response.status, 200);
  assert.equal(requestedPath, "/swat-redline-logo.svg");
  assert.match(response.headers.get("content-type"), /image\/svg\+xml/);
  assert.equal(await response.text(), "<svg/>");
});
