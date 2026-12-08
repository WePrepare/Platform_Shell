/**
 * The roadmap's mini interview: a short M06 interview on ONE topic, and its result read back into the map.
 *
 * Starting it creates a session focused on the topic's concept and remembers which topic it was for. M06's own stage
 * runs it. Back on the roadmap, `settle` reads the report; how it scores is M07's rule (`interviewScore`).
 */
import { ApiError, api } from "@ai/core";
import { interviewScore, stopById, type Stop } from "@ai/m07";

const KEY = "ai.dsaCheckpoint";
/** Long enough for about four questions on one topic, short enough to be a checkpoint and not a mock. */
const MINUTES = 10;

export interface Pending {
  stopId: string;
  sessionId: string;
}

export type Outcome =
  | { kind: "running"; stop: Stop; sessionId: string }
  /** `score` is undefined when the interview ended with nothing judged. */
  | { kind: "ended"; stop: Stop; sessionId: string; score?: number };

function pending(): Pending | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as Pending | null;
    return p && p.stopId && p.sessionId ? p : null;
  } catch {
    return null;
  }
}

function remember(p: Pending | null): void {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p));
    else localStorage.removeItem(KEY);
  } catch {
    /* a private window: the result is not carried back, the interview still runs */
  }
}

/** Creates the focused session, starts it, and returns its id for the caller to open. */
export async function startCheckpoint(stop: Stop): Promise<string> {
  const label = stop.name.toLowerCase();
  // An unresolved topic still gets an interview on its name, never a dead end.
  const concept = await api
    .post<{ resolved: Record<string, string | null> }>("/v1/concepts/resolve", { labels: [label] })
    .then((r) => r.resolved[label] ?? null)
    .catch(() => null);
  const session = await api.post<{ id: string }>("/v1/interviews", {
    mode: "practice",
    minutes: MINUTES,
    focus_concepts: concept ? [concept] : [],
    focus_label: stop.name,
  });
  // No behavioural warm-up: ten minutes open on the topic.
  const planned = await api.post<{ plan: { segments: { index: number; kind: string }[] } | null }>(`/v1/interviews/${session.id}/plan`);
  for (const segment of planned.plan?.segments ?? []) {
    if (segment.kind === "warmup") await api.del(`/v1/interviews/${session.id}/plan/segments/${segment.index}`).catch(() => null);
  }
  await api.post(`/v1/interviews/${session.id}/start`);
  remember({ stopId: stop.id, sessionId: session.id });
  return session.id;
}

/**
 * Looks at the interview a checkpoint started. An ended one is forgotten once read. A session that no longer exists
 * is forgotten too; any other failure keeps it, so a backend that is down does not lose the student's result.
 */
export async function settle(): Promise<Outcome | null> {
  const p = pending();
  const stop = p && stopById(p.stopId);
  if (!p || !stop) return null;
  let report: { status: string; summary?: { status_counts?: Record<string, number> } };
  try {
    report = await api.get(`/v1/interviews/${p.sessionId}/report`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) remember(null);
    return null;
  }
  if (report.status !== "ended" && report.status !== "aborted") return { kind: "running", stop, sessionId: p.sessionId };
  remember(null);
  return { kind: "ended", stop, sessionId: p.sessionId, score: interviewScore(report.summary?.status_counts ?? {}) };
}
