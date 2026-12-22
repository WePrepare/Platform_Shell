/**
 * The welcome's five circles (src/lib/milestones.ts): what is read off a resume, and the line under each circle.
 *
 *   npm test
 */
import {
  academicsLine,
  addableCourses,
  aimLine,
  bestGrades,
  cgpaFrom,
  gradeScale,
  gradeStart,
  handlesFromLinks,
  prepLine,
  satCourses,
  whereLine,
} from "../src/lib/milestones.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

// ── a resume's links ──────────────────────────────────────────────────────
check(
  "handles and the first repo from a resume's links",
  handlesFromLinks([
    "https://leetcode.com/u/varun_k/",
    "codeforces.com/profile/varunk",
    "https://www.codechef.com/users/varun99",
    "https://www.hackerrank.com/profile/varun_k",
    "https://github.com/varunk/url-shortener.git",
    "https://github.com/varunk/other",
  ]),
  {
    handles: { leetcode: "varun_k", codeforces: "varunk", codechef: "varun99", hackerrank: "varun_k" },
    repo: "https://github.com/varunk/url-shortener",
  },
);
check(
  "a site's own pages and a bare GitHub profile name nobody",
  handlesFromLinks(["https://leetcode.com/problems/two-sum/", "https://github.com/varunk", "https://leetcode.com/varun_old"]),
  { handles: { leetcode: "varun_old" }, repo: "" },
);

// ── the CGPA ──────────────────────────────────────────────────────────────
check("the first grade that reads as a CGPA", cgpaFrom([{ grade: null }, { grade: "8.42 / 10" }, { grade: "9.1" }]), "8.42");
check("a percentage is kept as written", cgpaFrom([{ grade: "84%" }]), "84%");
check("nothing that reads as one", cgpaFrom([{ grade: "First class" }]), "");
check(
  "a CGPA on a line of its own is read from the text",
  cgpaFrom([{ grade: null }], "B.Tech in CSE, 2023 - 2027\nCGPA: 8.42\nPROJECTS"),
  "8.42",
);
check("an entry's grade wins over the text", cgpaFrom([{ grade: "9.1" }], "CGPA: 8.42"), "9.1");
check("a figure that is not a grade is not one", cgpaFrom([], "a 12k-node graph; scored 98 in GPA-free mocks"), "");

// ── courses sat, and grades ───────────────────────────────────────────────
const course = (code: string, title: string, taught = true) => ({
  code,
  title,
  category: null,
  ltp: null,
  credits: null,
  concepts: taught ? [{ id: `concept:${code}`, name: title, hits: 1, matched: [] }] : [],
});
const curriculum = {
  id: "x",
  name: "B.Tech CSE",
  short: "CSE",
  institution: "",
  curriculum_year: 2023,
  source: { file: "", sha256: "", pages: 0 },
  ontology_version: "1",
  semesters: [
    { number: 1, courses: [course("C1", "Programming"), course("H1", "Constitution", false)], slots: [] },
    { number: 2, courses: [course("C2", "Data Structures")], slots: [] },
    { number: 3, courses: [course("C3", "Operating Systems")], slots: [] },
  ],
  electives: [{ name: "PE", kind: "professional" as const, courses: [course("E1", "Compilers"), course("C2", "Data Structures")] }],
  grade_scale: { O: 10, "A+": 9, A: 8, B: 6 },
};
check(
  "semester 3 has sat 1 and 2, latest first, only what an interview asks",
  satCourses(curriculum, 3, false).map((c) => `${c.semester}:${c.course.code}`),
  ["2:C2", "1:C1"],
);
check("graduated has sat all of them", satCourses(curriculum, null, true).map((c) => c.course.code), ["C3", "C2", "C1"]);
check("no semester, not graduated: none", satCourses(curriculum, null, false), []);
check("an elective can be added; listed ones are not offered", addableCourses(curriculum, new Set(["C1", "C2"])).map((c) => c.code), ["E1", "C3"]);
check("the curriculum's own scale, best first", gradeScale(curriculum).map(([g]) => g), ["O", "A+", "A", "B"]);
check("UGC's when it names none", gradeScale({ ...curriculum, grade_scale: {} }).length, 8);
const titles = new Map([["C1", "Programming"], ["C2", "Data Structures"], ["C3", "Operating Systems"]]);
const graded = bestGrades({ C1: "A", C2: "O", C3: "", X9: "Q" }, (c) => titles.get(c), gradeScale(curriculum));
check("best grade first; blanks and letters off the scale dropped", graded.map((g) => `${g.title} ${g.grade}`), ["Data Structures O", "Programming A"]);
check("O and A+ start hard, A harder, the rest as asked", [1, 0.9, 0.8, 0.7].map(gradeStart), ["hard", "hard", "harder", null]);

// ── the line under each circle ────────────────────────────────────────────
check(
  "academics",
  academicsLine({ cgpa: "8.42", programme: "B.Tech CSE", semester: 5, graduated: false }),
  "CGPA 8.42 · B.Tech CSE · Semester 5",
);
check("academics, nothing said yet", academicsLine({ cgpa: "", programme: "", semester: null, graduated: false }), "");
check("aim", aimLine(" Backend developer "), "Aiming for Backend developer");
check(
  "where you are",
  whereLine({ handles: { leetcode: "v", codechef: " " }, repo: "https://github.com/v/r", graded: [...graded, { title: "OS", grade: "B" }, { title: "CN", grade: "B" }] }),
  "LeetCode, GitHub · Data Structures O, Programming A +2",
);
check("where you are, nothing yet", whereLine({ handles: {}, repo: "", graded: [] }), "");
check("prep, before the pace is picked", prepLine({ goal: 3, drive: null, touched: false }), "");
check("prep", prepLine({ goal: 1, drive: "TCS Digital", touched: true }), "1 session a week · TCS Digital next");
