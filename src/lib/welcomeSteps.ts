/**
 * The welcome's steps, grouped into the five milestones the student sees (2026-12-22).
 *
 * The founders' story, the same one the website's home page tells: academically qualified, come across
 * WePrepare, tell us where you are, have us handle your prep, your first offer letter. Each step belongs to
 * one milestone, and the path at the bottom of the screen shows the milestones reached so far, one circle at a
 * time, each with what the student entered under it (`ui/MilestonePath.tsx`, `lib/milestones.ts`).
 *
 * Progress is "milestone n of 5", and five never changes. It used to be "Step n of N", where N moved when a
 * programme was picked on the first step ("Step 1 of 5", then "Step 2 of 4": 20 Dec live run, row 1); the
 * steps inside a milestone can still come and go (courses and grades need a programme), but the number a
 * student is shown cannot.
 */
export type WelcomeStep = "resume" | "aim" | "profiles" | "courses" | "grades" | "drives" | "rhythm" | "consent";

export const MILESTONES = [
  "Academically qualified",
  "Come across WePrepare",
  "Tell us where you are",
  "Have us handle your prep",
  "Your first offer letter",
] as const;

/** The milestone each step fills. The last milestone is the finish, not a step. */
export const MILESTONE_OF: Record<WelcomeStep, number> = {
  resume: 0,
  aim: 1,
  profiles: 2,
  courses: 2,
  grades: 2,
  drives: 3,
  rhythm: 3,
  consent: 3,
};

export function welcomeSteps(opts: {
  /** A programme with a curriculum and a semester (or graduated): the courses step can list them. */
  hasProgramme: boolean;
  /** This semester is a semester the student is taking (not graduated). */
  hasSemester: boolean;
  /** The programme has courses the student has already sat that teach something asked: grades can be given. */
  hasSatCourses: boolean;
  askConsent: boolean;
}): WelcomeStep[] {
  const { hasProgramme, hasSemester, hasSatCourses, askConsent } = opts;
  return [
    "resume",
    "aim",
    "profiles",
    ...(hasProgramme && hasSemester ? (["courses"] as const) : []),
    ...(hasProgramme && hasSatCourses ? (["grades"] as const) : []),
    "drives",
    "rhythm",
    ...(askConsent ? (["consent"] as const) : []),
  ];
}
