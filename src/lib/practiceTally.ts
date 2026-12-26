/**
 * What a student has practised, by kind, and how many times each (the owner, 26 December: "a visible count
 * on what all has been practised by him and how much each"). Counts of things done, like `practice.ts`: an
 * interview only opened is not one, and a count that could not be read is null, never 0.
 *
 * Free of imports from the app, so it runs under `npm test`.
 */
import { practised, type PracticeSession } from "./practice.ts";

export interface TallySession extends PracticeSession {
  kind: string;
  /** M06's name for a round written for one job ("HR round"); absent for any other interview. */
  round_title?: string | null;
}

export interface TallyRow {
  key: string;
  label: string;
  /** Null when it could not be counted just now. */
  count: number | null;
  to: string;
}

/** Interviews by kind, the most practised first. */
export function interviewTally(sessions: TallySession[]): TallyRow[] {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    if (!practised(s)) continue;
    const label = s.kind === "drill" ? "Resume line drill" : (s.round_title ?? "Mock interview");
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts]
    .map(([label, count]) => ({ key: label, label, count, to: "/mock" }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** M10: a set with something finished, or left part-way. One still open is not counted yet. */
export function aptitudeDone(attempts: { status: string }[]): number {
  return attempts.filter((a) => a.status !== "open").length;
}

/** M17's card: every go at every drill on the path. */
export function drillsDone(card: { path?: { drills: { attempts: number }[] }[] }): number {
  return (card.path ?? []).flatMap((stage) => stage.drills).reduce((sum, drill) => sum + drill.attempts, 0);
}

/** M20: a viva with at least one question answered. */
export function vivasDone(vivas: { answered: number }[]): number {
  return vivas.filter((v) => v.answered > 0).length;
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The saved job description a drive is for: the same company, by its name. A drive typed as "Learnly campus
 * drive" is Learnly's; a company whose name is only part of another word is not. Newest first, as M02 lists them.
 */
export function jobForDrive<T extends { company_name: string }>(drive: { label: string }, jobs: T[]): T | null {
  const label = ` ${words(drive.label)} `;
  return jobs.find((job) => words(job.company_name) !== "" && label.includes(` ${words(job.company_name)} `)) ?? null;
}
