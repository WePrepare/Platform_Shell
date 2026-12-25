/**
 * How one module's answer to "erase this student" is read (2026-12-11).
 *
 * Kept free of imports so a test can run it under plain node.
 *
 * A module that has nothing on the student still answers 200 or 204: "an erase of nothing is not
 * an error". So a 404 is NOT "nothing there". It is the proxy or the module saying it has no such
 * route, i.e. a module that has not been updated to erase yet. Counting it as done would tell a
 * student their data is gone while it is not.
 */
export type EraseState =
  /** The module answered 2xx: whatever it held on the student is gone (possibly nothing). */
  | "done"
  /** 401 or 403: the module refused. Signing in again may help; pressing the button again will not. */
  | "refused"
  /** 404: no erase route there yet. Needs the module updated, not the student's patience. */
  | "unsupported"
  /** Down, timed out, or any other error. Worth another try. */
  | "unreachable";

/** The state for a call that threw. A call that returned is `done`. */
export function stateOfError(error: unknown): Exclude<EraseState, "done"> {
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 401 || status === 403) return "refused";
  if (status === 404) return "unsupported";
  return "unreachable";
}

/** Headings for the lines that say what was not confirmed, in the order they are shown. */
export const FAILURE_HEADINGS: ReadonlyArray<readonly [Exclude<EraseState, "done">, string]> = [
  ["unreachable", "Could not be reached"],
  ["unsupported", "Not ready to delete this yet"],
  ["refused", "Refused the request"],
];

/** One line per kind of failure: "Could not be reached: marks, resumes." Nothing for what worked. */
export function failureLines(items: ReadonlyArray<{ label: string; state: EraseState }>): string[] {
  return FAILURE_HEADINGS.flatMap(([state, heading]) => {
    const labels = items.filter((i) => i.state === state).map((i) => inSentence(i.label));
    return labels.length ? [`${heading}: ${labels.join(", ")}.`] : [];
  });
}

export function confirmedDeletion(items: ReadonlyArray<{ label: string; state: EraseState }>): string {
  const labels = items.filter((item) => item.state === "done").map((item) => inSentence(item.label));
  return labels.length ? `Deletion confirmed for ${labels.join(", ")}.` : "No deletion was confirmed.";
}

/** Only an `unreachable` module is worth asking again straight away. */
export const worthRetrying = (state: EraseState): boolean => state === "unreachable";

/** A label inside a sentence: "Marks" is "marks", but "AI research", "GitHub" and "Rovix" are names. */
function inSentence(label: string): string {
  const first = label.split(/[\s:]/)[0]!;
  return first === "Rovix" || /[A-Z]/.test(first.slice(1)) ? label : label[0]!.toLowerCase() + label.slice(1);
}
