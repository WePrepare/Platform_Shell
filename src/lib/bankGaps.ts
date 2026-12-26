/**
 * What jobs ask for that the question bank barely covers (the owner, 26 December: "if we find a requirement that
 * is not widely covered that should report on the platform analysis page").
 *
 * M02 counts what postings ask for; M05 counts the questions it holds on each topic. Free of imports, so it runs
 * under `npm test`.
 */

export interface Asked {
  text: string;
  concept_ids: string[];
  measured_by: string[];
  postings: number;
  roles: string[];
}

export interface Gap extends Asked {
  /** Questions we hold on it: 0 when it matches no topic of ours. */
  questions: number;
}

/** Questions one ten-minute round asks. With fewer than this on a topic, a student has seen them all in one go. */
export const ONE_ROUND = 5;

export function bankGaps(asked: Asked[], coverage: Record<string, { total: number }>): Gap[] {
  return asked
    // "Go-getter attitude": M02 says nothing could test it, so a question is not what is missing.
    .filter((r) => r.measured_by.length > 0)
    .map((r) => ({
      ...r,
      questions: [...new Set(r.concept_ids)].reduce((sum, id) => sum + (coverage[id]?.total ?? 0), 0),
    }))
    .filter((r) => r.questions < ONE_ROUND)
    .sort((a, b) => b.postings - a.postings || a.questions - b.questions || a.text.localeCompare(b.text));
}
