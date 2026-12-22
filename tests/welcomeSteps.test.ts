/**
 * The welcome's steps and milestones (src/lib/welcomeSteps.ts). Progress is "milestone n of 5", and every
 * step belongs to one of the first four: the fifth is the finish.
 *
 *   npm test
 */
import { MILESTONES, MILESTONE_OF, welcomeSteps } from "../src/lib/welcomeSteps.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const all = { hasProgramme: true, hasSemester: true, hasSatCourses: true, askConsent: true };

check("five milestones, the website's five", MILESTONES.length, 5);
check(
  "every step, in order",
  welcomeSteps(all),
  ["resume", "aim", "profiles", "courses", "grades", "drives", "rhythm", "consent"],
);
check(
  "no programme: no courses and no grades",
  welcomeSteps({ ...all, hasProgramme: false }),
  ["resume", "aim", "profiles", "drives", "rhythm", "consent"],
);
check(
  "first semester: courses, but nothing sat to grade",
  welcomeSteps({ ...all, hasSatCourses: false }),
  ["resume", "aim", "profiles", "courses", "drives", "rhythm", "consent"],
);
check(
  "graduated: grades, but no semester's courses",
  welcomeSteps({ ...all, hasSemester: false }),
  ["resume", "aim", "profiles", "grades", "drives", "rhythm", "consent"],
);
check("consent already given: no consent step", welcomeSteps({ ...all, askConsent: false }).includes("consent"), false);

// The milestones only move forward, step by step, and none is skipped.
const milestones = welcomeSteps(all).map((k) => MILESTONE_OF[k]);
check("milestones in order", milestones, [0, 1, 2, 2, 2, 3, 3, 3]);
check(
  "no milestone is skipped whatever steps there are",
  [welcomeSteps({ ...all, hasProgramme: false }), welcomeSteps({ ...all, askConsent: false })].map((keys) => [
    ...new Set(keys.map((k) => MILESTONE_OF[k])),
  ]),
  [
    [0, 1, 2, 3],
    [0, 1, 2, 3],
  ],
);
