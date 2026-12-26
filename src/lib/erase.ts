/**
 * "Delete everything" (Settings), across the platform (2026-12-10).
 *
 * Settings promised "delete all of it" and called only M04, so a student who deleted everything
 * still had every interview answer in M06, every mark (with a copy of the answer) in M13, their
 * resumes in M01, and so on. Each module that keeps something about a student now has its own
 * erase route (tag `rights`), and this asks every one of them.
 *
 * They run side by side and each answers for itself. A module that is down erases nothing and
 * says so; the student can press the button again, and the parts already done stay done (an
 * erase of nothing is not an error). The skill graph goes last: it is the one place that also
 * keeps the consent record, marked withdrawn, as the record of when the student left.
 *
 * M02's contract test names this file as the caller of its route, so the path stays spelled out.
 */
import { api } from "@ai/core";

import { stateOfError, type EraseState } from "./eraseOutcome";
import { GD_WEB } from "./gd";

export interface ErasePart {
  module: string;
  /** What it holds, in the student's words. */
  label: string;
  path: (candidateId: string) => string;
}

export const ERASE_PARTS: ErasePart[] = [
  { module: "M06", label: "Interviews and your answers", path: (id) => `/v1/interviews/candidate/${id}` },
  { module: "M13", label: "Marks", path: (id) => `/v1/evaluations/candidate/${id}` },
  { module: "M01", label: "Resumes", path: (id) => `/v1/resumes/candidate/${id}` },
  { module: "M02", label: "Saved jobs", path: (id) => `/v1/jds/candidate/${id}` },
  { module: "M11", label: "Kept recordings", path: (id) => `/v1/voice/candidate/${id}` },
  { module: "M16", label: "Talks with your mentor", path: (id) => `/v1/counsel/candidates/${id}` },
  { module: "M20", label: "Vivas and your uploads", path: (id) => `/v1/vivas/candidate/${id}` },
  { module: "M22", label: "Goals", path: (id) => `/v1/goals/candidate/${id}` },
  { module: "M24", label: "Reports", path: (id) => `/v1/analysis/candidates/${id}/reports` },
  { module: "M21", label: "Rovix", path: (id) => `/v1/rovix/candidate/${id}` },
  // 2026-12-20: M09 had its erase route since FR-9.19 and was never asked, so a student's saved
  // points, talks and AI research vivas stayed while the page listed nothing about them.
  { module: "M09", label: "AI research: saved points, talks and vivas", path: (id) => `/v1/ai-research/candidate/${id}` },
  // 2026-12-20: M07 keeps live-coding progress and drafts with the account now (finding 25).
  { module: "M07", label: "Live coding: progress and drafts", path: (id) => `/v1/coding/candidate/${id}` },
  // 2026-12-25: these three kept a student's rows and had no erase route at all, so the check for a
  // route nobody asks could not see them.
  { module: "M10", label: "Aptitude tests", path: (id) => `/v1/oa/candidate/${id}` },
  { module: "M17", label: "Speaking coach: your answers and drills", path: (id) => `/v1/coach/candidate/${id}` },
  { module: "M18", label: "Integrity checks and flags", path: (id) => `/v1/integrity/candidate/${id}` },
  // 2026-12-25: the page said a linked GitHub profile was not included; M03 has an erase route now.
  { module: "M03", label: "GitHub: repositories we read and coding profiles you linked", path: (id) => `/v1/repos/candidate/${id}` },
  // 2026-12-25: the last thing the page said it could not delete.
  { module: "M15", label: "Company reports you wrote", path: (id) => `/v1/submissions/candidate/${id}` },
  // 2026-12-26: kept by this app's own server (server/problemReports.ts).
  { module: "APP", label: "Problems you reported", path: (id) => `/v1/problem-reports/candidate/${id}` },
  { module: "APP", label: "When you used the app, and which pages", path: (id) => `/v1/activity/candidate/${id}` },
];

/** Group discussion is asked only where it is open: a site without it holds nothing there to delete. */
if (GD_WEB) {
  ERASE_PARTS.push({ module: "M14", label: "Group discussions", path: (id) => `/v1/gd/candidate/${id}` });
}

/** Last, on its own: see the note above. */
export const SKILL_GRAPH: ErasePart = {
  module: "M04",
  label: "Skill graph and profile",
  path: (id) => `/v1/candidates/${id}/memory`,
};

export interface EraseOutcome {
  part: ErasePart;
  state: EraseState;
  /** Kept so callers can ask "did it work" without knowing the states. */
  ok: boolean;
}

/**
 * Ask these modules to erase the student. Never throws: each part says how it went.
 *
 * The skill graph, if it is among them, still goes last and on its own. A retry passes only the
 * parts that failed, so what is already gone is not asked again.
 */
export async function eraseParts(candidateId: string, parts: ErasePart[]): Promise<EraseOutcome[]> {
  const ask = async (part: ErasePart): Promise<EraseOutcome> => {
    try {
      await api.del(part.path(candidateId));
      return { part, state: "done", ok: true };
    } catch (error) {
      return { part, state: stateOfError(error), ok: false };
    }
  };
  const outcomes = await Promise.all(parts.filter((p) => p !== SKILL_GRAPH).map(ask));
  if (parts.includes(SKILL_GRAPH)) outcomes.push(await ask(SKILL_GRAPH));
  return outcomes;
}

/** Keep the visible confirmation and the actual requests in sync. */
export const ERASE_REQUEST = [...ERASE_PARTS, SKILL_GRAPH];

export const eraseEverywhere = (candidateId: string): Promise<EraseOutcome[]> =>
  eraseParts(candidateId, ERASE_REQUEST);
