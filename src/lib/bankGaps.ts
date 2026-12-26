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

/** The fewest questions a topic that jobs ask for should have (the owner, 26 December: at least 50 on each). */
export const ENOUGH = 50;

export function bankGaps(asked: Asked[], coverage: Record<string, { total: number }>): Gap[] {
  return asked
    // "Go-getter attitude": M02 says nothing could test it, so a question is not what is missing.
    .filter((r) => r.measured_by.length > 0)
    .map((r) => ({
      ...r,
      questions: [...new Set(r.concept_ids)].reduce((sum, id) => sum + (coverage[id]?.total ?? 0), 0),
    }))
    .filter((r) => r.questions < ENOUGH)
    .sort((a, b) => b.postings - a.postings || a.questions - b.questions || a.text.localeCompare(b.text));
}

/** A topic a student has been asked all of, or nearly all of (M06's `/v1/interviews/questions-used`). */
export interface UsedUp {
  concept_id: string;
  name: string;
  questions: number;
  finished: number;
  nearly: number;
  most: number;
}

/** "2 students have been asked all 53", or how near the nearest one is. */
export function usedUpLine(topic: UsedUp): string {
  const n = topic.finished || topic.nearly;
  const who = n === 1 ? "1 student has" : `${n} students have`;
  if (topic.finished) return `${who} been asked all ${topic.questions}`;
  return n === 1
    ? `1 student has been asked ${topic.most} of ${topic.questions}`
    : `${who} been asked nearly all, the most ${topic.most} of ${topic.questions}`;
}
