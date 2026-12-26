/**
 * What the welcome's pass says at each milestone, and what it reads off a resume to fill them (2026-12-22).
 *
 * The founders asked that a student "actually see what he is entering": each milestone the student has
 * reached shows on the pass what they told us there (their CGPA, the role they're aiming for, the profiles
 * they linked and their best grades, their pace). These are the pure parts, so they can be tested without a
 * browser: the screens are in `pages/Welcome.tsx` and `ui/CandidatePass.tsx`.
 */
import type { Course, Curriculum } from "@ai/m04";

/** The coding platforms M03 reads (`gh_analyzer/coding_profiles.py`). */
export type CodingSite = "leetcode" | "codeforces" | "codechef" | "hackerrank";
export const CODING_SITES: readonly CodingSite[] = ["leetcode", "codeforces", "codechef", "hackerrank"];
export const SITE_NAME: Record<CodingSite, string> = {
  leetcode: "LeetCode",
  codeforces: "Codeforces",
  codechef: "CodeChef",
  hackerrank: "HackerRank",
};

/** M04's assumption when a curriculum names no scale of its own: the UGC ten-point letters. */
export const UGC_SCALE: Record<string, number> = { O: 10, "A+": 9, A: 8, "B+": 7, B: 6, C: 5, P: 4, F: 0 };

/** M03 accepts these characters in a handle (`HANDLE` in coding_profiles.py). */
const HANDLE = "([A-Za-z0-9_.-]{1,40})";
/** Paths on a site that are pages, not people. */
const NOT_A_PERSON = new Set(["problems", "problemset", "contest", "contests", "discuss", "explore", "challenges", "domains", "dashboard", "u", "profile", "users"]);
const SITE_PATTERNS: [CodingSite, RegExp][] = [
  ["leetcode", new RegExp(`leetcode\\.com/(?:u/)?${HANDLE}/?(?:[?#].*)?$`, "i")],
  ["codeforces", new RegExp(`codeforces\\.com/profile/${HANDLE}`, "i")],
  ["codechef", new RegExp(`codechef\\.com/users/${HANDLE}`, "i")],
  ["hackerrank", new RegExp(`hackerrank\\.com/(?:profile/)?${HANDLE}/?(?:[?#].*)?$`, "i")],
];
const REPO = /github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9_.-]{1,100}?)(?:\.git)?\/?(?:[?#].*)?$/i;

/**
 * The coding handles and the first GitHub repository linked on a resume. A link to a site's own pages
 * ("leetcode.com/problems/two-sum") names nobody and is skipped; so is a GitHub profile with no repository,
 * because M03 analyses repositories.
 */
export function handlesFromLinks(links: readonly string[]): { handles: Partial<Record<CodingSite, string>>; repo: string } {
  const handles: Partial<Record<CodingSite, string>> = {};
  let repo = "";
  for (const raw of links) {
    const link = raw.trim();
    for (const [site, pattern] of SITE_PATTERNS) {
      const found = link.match(pattern)?.[1];
      if (found && !handles[site] && !NOT_A_PERSON.has(found.toLowerCase())) handles[site] = found;
    }
    const r = link.match(REPO);
    if (!repo && r) repo = `https://github.com/${r[1]}/${r[2]}`;
  }
  return { handles, repo };
}

/** M01's own pattern for a grade on a resume (`entities.py`), for a CGPA on a line of its own. */
const GRADE_ON_RESUME = /\b(?:CGPA|GPA)\b[\s:=-]*(\d{1,2}(?:\.\d{1,2})?)(?!\d)/i;

/**
 * A CGPA as M04 keeps it ("8.42", "84%"): the first education grade that reads as one. M01 takes a grade
 * only from the degree's own line, and "CGPA: 8.42" is as often on the line below it, so the resume's text
 * is read for one when no entry carries it. "" when neither has one.
 */
export function cgpaFrom(education: readonly { grade: string | null }[], text = ""): string {
  for (const entry of education) {
    const grade = (entry.grade ?? "").trim().replace(/\s*\/\s*10(?:\.0+)?$/, "");
    if (/^\d{1,3}(\.\d{1,2})?%?$/.test(grade)) return grade;
  }
  return text.match(GRADE_ON_RESUME)?.[1] ?? "";
}

/** The letters a course can be graded with, best first: the curriculum's own scale, else UGC's. */
export function gradeScale(curriculum: Curriculum | undefined): [string, number][] {
  const own = (curriculum as (Curriculum & { grade_scale?: Record<string, number> }) | undefined)?.grade_scale;
  const scale = own && Object.keys(own).length ? own : UGC_SCALE;
  return Object.entries(scale).sort((a, b) => b[1] - a[1]);
}

/**
 * M04's answer for a course with no grade yet, or one the student doesn't remember (24 Dec audit, A14; the
 * owner's call). It still answers the course, counts for nothing (it is on no scale, so `bestGrades` and M06's
 * seeding pass over it), and comes from M04 so the shell never spells it. Null from an M04 that predates it.
 */
export function notGraded(curriculum: Curriculum | undefined): string | null {
  const token = (curriculum as (Curriculum & { not_graded?: unknown }) | undefined)?.not_graded;
  return typeof token === "string" && token ? token : null;
}

/**
 * The courses a student has already sat that teach something an interview asks, latest semester first:
 * every earlier semester's, or all eight once graduated. These are the ones a grade can start a topic from.
 */
export function satCourses(
  curriculum: Curriculum | undefined,
  semester: number | null,
  graduated: boolean,
): { semester: number; course: Course }[] {
  if (!curriculum || (semester === null && !graduated)) return [];
  return curriculum.semesters
    .filter((s) => graduated || (semester !== null && s.number < semester))
    .sort((a, b) => b.number - a.number)
    .flatMap((s) => s.courses.filter((c) => c.concepts.length > 0).map((course) => ({ semester: s.number, course })));
}

/** Any other course the curriculum teaches something in (an elective sat earlier), by title. */
export function addableCourses(curriculum: Curriculum | undefined, listed: ReadonlySet<string>): Course[] {
  if (!curriculum) return [];
  const all = new Map<string, Course>();
  for (const s of curriculum.semesters) for (const c of s.courses) all.set(c.code, c);
  for (const b of curriculum.electives) for (const c of b.courses) if (!all.has(c.code)) all.set(c.code, c);
  return [...all.values()].filter((c) => c.concepts.length > 0 && !listed.has(c.code)).sort((a, b) => a.title.localeCompare(b.title));
}

/** The graded courses, best grade first, as "Operating Systems A+". */
export function bestGrades(
  grades: Readonly<Record<string, string>>,
  titleOf: (code: string) => string | undefined,
  scale: [string, number][],
): { title: string; grade: string; points: number }[] {
  const points = new Map(scale);
  const top = Math.max(0, ...scale.map(([, p]) => p));
  return Object.entries(grades)
    .filter(([, grade]) => grade && points.has(grade))
    .map(([code, grade]) => ({ title: titleOf(code) ?? code, grade, points: top ? points.get(grade)! / top : 0 }))
    .sort((a, b) => b.points - a.points || a.title.localeCompare(b.title));
}

/* ── the line for each milestone ─────────────────────────────────────────── */

export function academicsLine(a: { cgpa: string; programme: string; semester: number | null; graduated: boolean }): string {
  return [
    a.cgpa ? `CGPA ${a.cgpa}` : "",
    a.programme,
    a.semester !== null ? `Semester ${a.semester}` : a.graduated ? "Graduated" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Circle 2 says the student is in the right place (the owner, 2026-12-22: "a motivating line"). */
export function aimLine(role: string): string {
  return role.trim() ? `You're in the right place, future ${role.trim()}` : "You're in the right place";
}

/**
 * Circle 3 says what linking does for the student, not a list of what they entered, and never their grades (the
 * owner, 2026-12-22). True to the modules: M03 reads the coding profiles and asks about the work behind them, and a
 * GitHub repo is analysed and asked about; "Just getting started" starts the student's topics at the easiest level.
 */
export function whereLine(w: {
  handles: Partial<Record<CodingSite, string>>;
  repo: string;
  /** "Just getting started": no coding profile yet (2026-12-22). */
  justStarting?: boolean;
  /** "My work isn't code": an aim with no coding in it (2026-12-26). */
  notCoding?: boolean;
}): string {
  const sites = [...CODING_SITES.filter((s) => w.handles[s]?.trim()).map((s) => SITE_NAME[s]), ...(w.repo.trim() ? ["GitHub"] : [])];
  if (sites.length) return `Your interviews will ask about your work on ${sites.length > 1 ? `${sites.slice(0, -1).join(", ")} and ${sites.at(-1)}` : sites[0]}`;
  if (w.justStarting) return "We start from the basics and build up with you";
  return w.notCoding ? "Your interviews will ask about your own work and the job you want" : "";
}

export function prepLine(p: { goal: number; paceChosen?: boolean; drive: string | null; touched: boolean }): string {
  if (!p.touched) return "";
  // The pace is shown once it is chosen, never the default nobody picked (24 Dec audit, A13). Callers that don't say
  // (Settings, tests written before) keep the old behaviour.
  const pace = p.paceChosen === false ? "" : `${p.goal} session${p.goal === 1 ? "" : "s"} a week`;
  return [pace, p.drive ? `${p.drive} next` : ""].filter(Boolean).join(" · ");
}

/** What a grade does to its topics, in the student's words: M06's `difficulty.SEED_LEVELS`. */
export function gradeStart(points: number): "hard" | "harder" | null {
  if (points >= 0.9) return "hard";
  if (points >= 0.8) return "harder";
  return null;
}

/* ── nothing is skipped (2026-12-22) ────────────────────────────────────── */

/**
 * Where the student's resume stands: read, being read, given but unreadable (M01 could not read the file,
 * or is down: the fields below it are then filled by hand), or not given yet.
 */
export type ResumeState = "read" | "reading" | "unreadable" | "none";

export interface StepAnswers {
  resume: ResumeState;
  name: string;
  cgpa: string;
  /** A curriculum id, "other", or "". */
  programme: string;
  branch: string;
  /** "1".."8", "graduated", or "". */
  term: string;
  role: string;
  handles: Partial<Record<CodingSite, string>>;
  repo: string;
  /** "Just getting started": the answer for a student with no coding profile yet. */
  justStarting: boolean;
  /** "My work isn't code": the answer for an aim with no coding in it. */
  notCoding?: boolean;
  courses: readonly string[];
  /** The course list loaded, so an empty one is the student's answer and not a page still loading. */
  coursesLoaded: boolean;
  /** Every course the grades step lists: the ones sat, and any the student added. */
  gradable: readonly string[];
  grades: Readonly<Record<string, string>>;
  paceChosen: boolean;
}

const CGPA_AS_KEPT = /^\d{1,3}(\.\d{1,2})?%?$/;

/**
 * What a step still needs before "Next" will go on, in the student's words; empty when it is answered.
 *
 * The founders (2026-12-22): "dont let them skip ... through this we aim to build trust", then "few things
 * can be skipped but the connection building thing shouldnt skip". Required: the resume and CGPA, the
 * coding profiles, this semester's courses, the grades and the pace; the role may be skipped. Two answers
 * are still answers, not skips: "No drives yet" (nothing to add is true for many), and declining consent,
 * which must stay free to refuse.
 */
export function stillNeeded(step: string, a: StepAnswers): string[] {
  switch (step) {
    case "resume":
      return [
        ...(a.resume === "none" ? ["your resume"] : a.resume === "reading" ? ["a moment while we read your resume"] : []),
        ...(a.name.trim() ? [] : ["your name"]),
        ...(CGPA_AS_KEPT.test(a.cgpa.trim()) ? [] : ["your CGPA"]),
        ...(!a.programme ? ["your programme"] : a.programme === "other" && !a.branch.trim() ? ["your branch"] : []),
        ...(a.term ? [] : ["your semester"]),
      ];
    // The role is the one step the founders left skippable: it can be set on Your goals later.
    case "profiles": {
      // "Just getting started" is an answer, for a student with no profile yet (2026-12-22).
      const any = CODING_SITES.some((s) => a.handles[s]?.trim()) || a.repo.trim() || a.justStarting || a.notCoding;
      return any ? [] : ["a coding profile, a GitHub repo, or one of the two answers above"];
    }
    case "courses":
      return a.coursesLoaded && a.courses.length === 0 ? ["at least one course"] : [];
    case "grades": {
      const left = a.gradable.filter((code) => !a.grades[code]).length;
      return left ? [`a grade for ${left} more course${left === 1 ? "" : "s"}`] : [];
    }
    case "rhythm":
      return a.paceChosen ? [] : ["how often you'll practise"];
    default:
      return [];
  }
}

/** "your CGPA and your semester." */
export function neededLine(needed: readonly string[]): string {
  if (!needed.length) return "";
  const list = needed.length === 1 ? needed[0]! : `${needed.slice(0, -1).join(", ")} and ${needed[needed.length - 1]}`;
  return `Still needed: ${list}.`;
}
