import assert from "node:assert/strict";
import { passed, readProgress, status, submission, suggestions, summary } from "../src/lib/codingProgress.ts";

const complete = { passed: 3, total: 3 };
const tiers = { visible: complete, hidden: complete, adversarial: complete, stress: complete };
const result = { status: "submitted", report: { tiers } };
const solved = submission(result);
assert.equal(status(solved), "Solved");
assert.equal(status({ saved: true }), "Not started");
assert.equal(status({ opened: 50 }), "Not started");
assert.equal(status(submission({ status: "compile_error" })), "Attempted");
assert.equal(status(submission({ ...result, report: { no_attempt: true } })), "Not started");
assert.equal(passed({ status: "submitted", report: { total: 100 } }), false);
for (const flag of ["execution_unavailable", "sandbox_error", "no_attempt"]) {
  assert.equal(passed({ ...result, report: { tiers, [flag]: true } }), false);
}
for (const name of Object.keys(tiers)) {
  for (const tier of [undefined, { passed: 0, total: 0 }, { passed: 2, total: 3 }]) {
    const failed = submission({ ...result, report: { tiers: { ...tiers, [name]: tier } } });
    assert.equal(status(failed), "Attempted");
    assert.equal(status({ ...solved, ...failed }), "Solved");
  }
}
assert.deepEqual(readProgress("broken"), {});
assert.deepEqual(readProgress("null"), {});
assert.equal(readProgress('{"a":{"solved":"yes","language":"oops"}}').a.language, undefined);
const problems = ["one", "two", "three"].map(id => ({ id, difficulty: "Easy", title: id }));
const progress = readProgress(JSON.stringify({
  one: { ...solved, opened: 99 }, two: { opened: 2, saved: true, language: "java" }, three: { opened: 1 },
}));
assert.equal(progress.two.saved, true);
assert.equal(progress.two.language, "java");
assert.equal(summary(problems, progress).solved, 1);
assert.equal(summary([], progress).percent, 0);
const day = new Date(2026, 10, 15);
const picks = suggestions(problems, progress, day);
assert.equal(picks.recent?.id, "two");
assert.equal(picks.daily?.id, "three");
assert.deepEqual(suggestions([problems[0]], progress, day), { recent: undefined, daily: undefined });
console.log("Coding progress tests passed");
