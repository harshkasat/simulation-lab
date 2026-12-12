import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../../src/app/api/status/route";

test("GET /api/status is live only when a key is configured, and never returns it", async () => {
  delete process.env.THESYS_API_KEY;
  assert.deepEqual(await GET().json(), { live: false });

  process.env.THESYS_API_KEY = "   ";
  assert.deepEqual(await GET().json(), { live: false });

  process.env.THESYS_API_KEY = "stub-key-for-tests";
  const response = GET();
  const text = await response.text();
  assert.equal(text, '{"live":true}');
  assert.equal(response.headers.get("cache-control"), "no-store");
});
