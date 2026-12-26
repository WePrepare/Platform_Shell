/**
 * What the candidate pass says (`ui/CandidatePass.tsx`): one row for each milestone before the finish, filled
 * with what the student entered there. A row ahead of the student stays blank, even if it was typed before they
 * went back.
 */
import { CODING_SITES, SITE_NAME, type CodingSite } from "./milestones.ts";

const LABELS = ["Degree", "Aiming for", "Where you are", "Your prep"] as const;

export type PassRow = { label: string; value: string; state: "done" | "current" | "ahead" };

/** "Aiming for" on the card: the role itself. */
export const aimValue = (role: string): string => role.trim();

/** The answer to "Tell us where you are" for an aim with no coding in it (2026-12-26). */
export const NOT_CODING = "My work isn't code";

/** "Where you are" on the card: what is linked, or the answer given instead. */
export function whereValue(w: {
  handles: Partial<Record<CodingSite, string>>;
  repo: string;
  justStarting: boolean;
  notCoding?: boolean;
}): string {
  const sites = [...CODING_SITES.filter((s) => w.handles[s]?.trim()).map((s) => SITE_NAME[s]), ...(w.repo.trim() ? ["GitHub"] : [])];
  return sites.length ? sites.join(" · ") : w.justStarting ? "Just getting started" : w.notCoding ? NOT_CODING : "";
}

export function passRows(reached: number, lines: readonly string[]): PassRow[] {
  return LABELS.map((label, i) => ({
    label,
    value: i <= reached ? (lines[i] ?? "") : "",
    state: i < reached ? "done" : i === reached ? "current" : "ahead",
  }));
}
