/** A sign-in that ran out is noticed (src/lib/signInEnded.ts). */
import assert from "node:assert/strict";

import { hasEnded, signInCheck, type DoorAnswer } from "../src/lib/signInEnded.ts";

let passed = 0;
async function test(name: string, run: () => void | Promise<void>): Promise<void> {
  await run();
  passed += 1;
  console.log(`ok - ${name}`);
}

function browser(answer: () => Promise<DoorAnswer | null>, signedIn = true) {
  const seen = { asked: 0, ended: 0 };
  const check = signInCheck({
    ask: () => {
      seen.asked += 1;
      return answer();
    },
    signedIn: () => signedIn,
    end: () => {
      seen.ended += 1;
      signedIn = false;
    },
  });
  return { seen, check };
}

await test("only the email door saying nobody is signed in ends it", () => {
  assert.equal(hasEnded({ mode: "email", session: null }), true);
  assert.equal(hasEnded({ mode: "email", session: { subject: "s" } }), false);
  assert.equal(hasEnded({ mode: "demo", session: null }), false);
  assert.equal(hasEnded({}), false);
  assert.equal(hasEnded(null), false);
});

await test("a sign-in that ran out is ended, once, however many requests were refused together", async () => {
  const { seen, check } = browser(async () => ({ mode: "email", session: null }));
  await Promise.all([check(), check(), check()]);
  assert.deepEqual(seen, { asked: 1, ended: 1 });
  await check();
  assert.deepEqual(seen, { asked: 1, ended: 1 });
});

await test("a good sign-in stays, and the next refusal asks again", async () => {
  const { seen, check } = browser(async () => ({ mode: "email", session: { subject: "s" } }));
  await check();
  await check();
  assert.deepEqual(seen, { asked: 2, ended: 0 });
});

await test("a door that cannot answer signs nobody out", async () => {
  const { seen, check } = browser(async () => {
    throw new TypeError("offline");
  });
  await check();
  assert.equal(seen.ended, 0);
});

await test("nobody signed in, nothing to ask", async () => {
  const { seen, check } = browser(async () => ({ mode: "email", session: null }), false);
  await check();
  assert.equal(seen.asked, 0);
});

console.log(`\n${passed} passed`);
