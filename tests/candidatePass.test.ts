/**
 * The candidate pass the welcome builds (src/lib/candidatePass.ts): what each of its rows says.
 *
 *   npm test
 */
import { passRows } from "../src/lib/candidatePass.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const lines = ["CGPA 8.42", "Backend Developer", "LeetCode: varun", "", ""];

check(
  "a row for each milestone before the finish",
  passRows(0, lines).map((r) => r.label),
  ["Degree", "Aiming for", "Where you are", "Your prep"],
);
check(
  "nothing from a milestone not reached yet, even if it was typed before going back",
  passRows(1, lines).map((r) => r.value),
  ["CGPA 8.42", "Backend Developer", "", ""],
);
check(
  "done, current, ahead",
  passRows(2, lines).map((r) => r.state),
  ["done", "done", "current", "ahead"],
);
check("an answer not given yet is an empty value", passRows(3, lines)[3]!.value, "");
