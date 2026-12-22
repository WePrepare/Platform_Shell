import assert from "node:assert/strict";
import { endSession } from "../src/lib/endSession.ts";

let called = false;
assert.equal(await endSession(async (url, options) => {
  called = true;
  assert.equal(url, "/auth/signout");
  assert.equal(options?.method, "POST");
  assert.equal(options?.credentials, "same-origin");
  return Response.json({ signed_out: true });
}), true);
assert.ok(called);
assert.equal(await endSession(async () => new Response("offline", { status: 503 })), false);
assert.equal(await endSession(async () => Response.json({})), false);
assert.equal(await endSession(async () => { throw new Error("offline"); }), false);
