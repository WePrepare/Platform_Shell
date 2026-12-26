/** What the other modules hold of a student's practice, counted for the pages that show it (`practiceTally.ts`). */
import { useQueries } from "@tanstack/react-query";

import { api } from "@ai/core";
import type { OtherPractice } from "@ai/m06";

import { readProgress } from "./codingProgress";
import { GD_WEB } from "./gd";
import { aptitudeDone, drillsDone, vivasDone } from "./practiceTally";
import { SDC_WEB } from "./sdc";

const FRESH_MS = 60_000;

/** Null for a count that did not come: that module is down, and nothing is known to be zero. */
export function useOtherPractice(candidate: string | null, enabled = true): OtherPractice[] {
  const on = enabled && Boolean(candidate);
  const read = (key: string, queryFn: () => Promise<number>) => ({
    queryKey: ["practised", key, candidate],
    queryFn,
    enabled: on,
    staleTime: FRESH_MS,
    refetchOnMount: "always" as const,
    retry: 1,
  });
  const [coach, aptitude, viva, code] = useQueries({
    queries: [
      read("coach", () => api.get<Parameters<typeof drillsDone>[0]>(`/v1/coach/candidates/${candidate}/card`).then(drillsDone)),
      read("aptitude", () => api.get<{ status: string }[]>(`/v1/oa/candidates/${candidate}/attempts?limit=500`).then(aptitudeDone)),
      read("viva", () => api.get<{ answered: number }[]>("/v1/vivas").then(vivasDone)),
      read("code", () =>
        api.get<{ items?: Record<string, string> }>("/v1/coding/practice/state").then(
          (kept) => Object.values(readProgress(kept.items?.progress ?? null)).filter((p) => p.attempted).length,
        ),
      ),
    ],
  });
  return [
    { key: "coach", label: "Communication coach", about: "Short spoken drills on how you say it.", done: coach.data ?? null, to: "/coach" },
    { key: "aptitude", label: "Aptitude practice", about: "Timed sections, the way an online assessment runs them.", done: aptitude.data ?? null, to: "/oa" },
    ...(GD_WEB ? [{ key: "gd", label: "Group discussion room", about: "Three to five AI peers, live.", done: null, to: "/gd" }] : []),
    { key: "code", label: "Live coding", about: "Write the code and run the tests. Counts the problems you've tried.", done: code.data ?? null, to: "/code", when: "coding" },
    { key: "design", label: "System design", about: SDC_WEB ? "Episodes from real systems, then design one." : "Episodes on how real systems are built.", done: null, to: "/system-design", when: "design" },
    // M02 never calls a job's requirement coursework, so this is counted in History and not offered for a job.
    { key: "viva", label: "Viva practice", about: "Questioned on your own course material.", done: viva.data ?? null, to: "/viva", when: "coursework" },
  ];
}
