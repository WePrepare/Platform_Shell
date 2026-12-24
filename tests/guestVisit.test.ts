/**
 * A guest visit (src/lib/guest.ts): the browser remembers which session is a
 * guest, so the welcome step is not forced on someone only looking around.
 *
 *   npm test
 */
import { isGuestVisit, markGuestVisit } from "../src/lib/guest.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const kept = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => void kept.set(key, value),
} as Storage;

check("nobody is a guest until marked", isGuestVisit("a"), false);
markGuestVisit("a");
check("the marked session is a guest", isGuestVisit("a"), true);
check("another student on the same browser is not", isGuestVisit("b"), false);

globalThis.localStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
} as unknown as Storage;
markGuestVisit("c");
check("storage switched off: still remembered until the page closes", isGuestVisit("c"), true);
check("storage switched off: others are not guests", isGuestVisit("d"), false);
