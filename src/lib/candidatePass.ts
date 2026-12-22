/**
 * What the candidate pass says (`ui/CandidatePass.tsx`): one row for each milestone before the finish, filled
 * with what the student entered there. A row ahead of the student stays blank, even if it was typed before they
 * went back.
 */
const LABELS = ["Degree", "Aiming for", "Where you are", "Your prep"] as const;

export type PassRow = { label: string; value: string; state: "done" | "current" | "ahead" };

export function passRows(reached: number, lines: readonly string[]): PassRow[] {
  return LABELS.map((label, i) => ({
    label,
    value: i <= reached ? (lines[i] ?? "") : "",
    state: i < reached ? "done" : i === reached ? "current" : "ahead",
  }));
}
