/**
 * The welcome's step count (src/lib/welcomeSteps.ts), pinned: it must never say one total and then another.
 *
 *   npm test
 */
import { welcomeSteps } from "../src/lib/welcomeSteps.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

// No programme chosen yet, on the first step: no total is quoted.
const first = welcomeSteps({ step: 0, hasProgramme: false, askConsent: true });
check("first step, no programme: not settled", first.settled, false);

// Leaving it without a programme: the total is now settled and it is the true one.
const second = welcomeSteps({ step: 1, hasProgramme: false, askConsent: true });
check("second step, no programme: settled", second.settled, true);
check("second step, no programme: no courses step", second.keys, ["you", "drives", "rhythm", "consent"]);

// With a programme the count is settled from the first step and the same on every step.
const totals = [0, 1, 2, 3, 4].map((step) => welcomeSteps({ step, hasProgramme: true, askConsent: true }));
check("programme chosen: settled from the start", totals.every((t) => t.settled), true);
check("programme chosen: one total throughout", new Set(totals.map((t) => t.keys.length)).size, 1);
check("programme chosen: five steps", totals[0]!.keys.length, 5);

// A student who already gave consent has one step fewer, throughout.
check(
  "consent given: four steps with a programme",
  welcomeSteps({ step: 2, hasProgramme: true, askConsent: false }).keys,
  ["you", "courses", "drives", "rhythm"],
);

// The one change that moves a total: choosing a programme while still on the first step. It is not settled
// before and settled after, so no number was quoted that then changed.
check(
  "choosing a programme settles the count, it does not change a quoted one",
  [first.settled, welcomeSteps({ step: 0, hasProgramme: true, askConsent: true }).settled],
  [false, true],
);
