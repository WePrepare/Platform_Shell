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

/**
 * What the Delete box calls itself. `true`: "Delete everything", because the button asks every module.
 * `false`: the narrower "Delete my skill graph and profile", for as long as you would rather not say
 * "everything" while most modules' erase routes are not merged yet. The copy above the button and the
 * per-module result message are honest either way; only the heading and the button's words change.
 */
export const DELETE_LABEL_SAYS_EVERYTHING = false;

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
];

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

/** Ask every module to erase the student. */
export const eraseEverywhere = (candidateId: string): Promise<EraseOutcome[]> =>
  eraseParts(candidateId, [...ERASE_PARTS, SKILL_GRAPH]);
