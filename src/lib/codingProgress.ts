import type { Language, ProblemSummary, SubmitResult } from "@ai/m07";

export type RecordEntry = {
  saved?: boolean;
  attempted?: boolean;
  solved?: boolean;
  opened?: number;
  language?: Language;
};
export type Progress = Record<string, RecordEntry>;

export function status(entry?: RecordEntry) {
  return entry?.solved ? "Solved" : entry?.attempted ? "Attempted" : "Not started";
}

export function passed(result: SubmitResult) {
  const report = result.report;
  if (result.status !== "submitted" || !report || report.no_attempt || report.execution_unavailable || report.sandbox_error) return false;
  const tiers = report.tiers as Record<string, { passed: number; total: number }> | undefined;
  return ["visible", "hidden", "stress", "adversarial"].every(name => {
    const tier = tiers?.[name];
    return tier && Number.isInteger(tier.total) && tier.total > 0 && tier.passed === tier.total;
  });
}

export function submission(result: SubmitResult): RecordEntry {
  if (result.report?.no_attempt) return {};
  if (passed(result)) return { attempted: true, solved: true };
  return result.status === "submitted" || result.status === "compile_error" ? { attempted: true } : {};
}

export function readProgress(raw: string | null): Progress {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const entries: Progress = {};
    for (const [id, value] of Object.entries(parsed)) {
      if (!/^[a-z0-9-]+$/.test(id) || !value || typeof value !== "object") continue;
      const item = value as RecordEntry;
      entries[id] = {
        saved: item.saved === true, solved: item.solved === true, attempted: item.attempted === true,
        opened: typeof item.opened === "number" ? item.opened : undefined,
        language: item.language && ["python", "java", "cpp", "javascript"].includes(item.language) ? item.language : undefined,
      };
    }
    return entries;
  } catch {
    return {};
  }
}

export function summary(problems: ProblemSummary[], progress: Progress) {
  const solved = problems.filter(p => progress[p.id]?.solved).length;
  return { solved, total: problems.length, percent: problems.length ? 100 * solved / problems.length : 0 };
}

export function suggestions(problems: ProblemSummary[], progress: Progress, today: Date) {
  const remaining = problems.filter(p => !progress[p.id]?.solved);
  const recent = remaining.filter(p => progress[p.id]?.opened)
    .sort((a, b) => progress[b.id].opened! - progress[a.id].opened!)[0];
  const options = remaining.filter(p => p !== recent);
  const solved = problems.length - remaining.length;
  const level = solved < 5 ? "Easy" : solved < 30 ? "Medium" : "Hard";
  const preferred = options.filter(p => p.difficulty === level);
  const pool = preferred.length ? preferred : options;
  const day = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000;
  return { recent, daily: pool.length ? pool[day % pool.length] : undefined };
}
