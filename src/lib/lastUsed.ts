/**
 * When this browser last opened each tool (24 Dec audit, A56): the shelves (Practise, Progress, Prepare) put the
 * last two tools used on top and say "last used" on each row. Kept in this browser only; nothing is sent.
 */
const KEY = "wp:last-used";
/** Per student, so one student's tools never show as another's on a shared computer. */
const keyFor = (owner: string | null | undefined) => `${KEY}:${owner ?? "guest"}`;

export function readLastUsed(owner?: string | null): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(keyFor(owner)) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function rememberUse(to: string, owner?: string | null, at: number = Date.now()): void {
  try {
    const all = readLastUsed(owner);
    all[to] = at;
    localStorage.setItem(keyFor(owner), JSON.stringify(all));
  } catch {
    /* storage blocked: the shelf just shows no "last used" */
  }
}

/** The tools used most recently first; ones never used keep their given order after them. */
export function recentFirst<T extends { to: string }>(tools: T[], used: Record<string, number>): T[] {
  return tools
    .map((tool, index) => ({ tool, index, at: used[tool.to] ?? 0 }))
    .sort((a, b) => b.at - a.at || a.index - b.index)
    .map(({ tool }) => tool);
}
