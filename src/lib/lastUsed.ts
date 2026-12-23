/**
 * When this browser last opened each tool (24 Dec audit, A56): the shelves (Practise, Progress, Prepare) put the
 * last two tools used on top and say "last used" on each row. Kept in this browser only; nothing is sent.
 */
const KEY = "wp:last-used";

export function readLastUsed(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function rememberUse(to: string, at: number = Date.now()): void {
  try {
    const all = readLastUsed();
    all[to] = at;
    localStorage.setItem(KEY, JSON.stringify(all));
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
