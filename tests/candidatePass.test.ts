/**
 * The candidate pass the welcome builds (src/lib/candidatePass.ts): what each of its rows says.
 *
 *   npm test
 */
import { aimValue, passRows, whereValue } from "../src/lib/candidatePass.ts";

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

// The card shows the answer itself; the encouraging sentences sit beside the question.
check("aiming for: the role as typed", aimValue("  Data scientist "), "Data scientist");
check(
  "where you are: the sites linked, then GitHub",
  whereValue({ handles: { codeforces: "v", leetcode: "v", codechef: " " }, repo: "https://github.com/v/x", justStarting: false }),
  "LeetCode · Codeforces · GitHub",
);
check("where you are: no profile yet is an answer", whereValue({ handles: {}, repo: "", justStarting: true }), "Just getting started");
check("where you are: work that isn't code is an answer", whereValue({ handles: {}, repo: "", justStarting: false, notCoding: true }), "My work isn't code");
check("where you are: blank until answered", whereValue({ handles: {}, repo: "", justStarting: false }), "");
