/** What students reported, as the team's page reads it (server/problemReports.ts). Free of imports, so it runs under `npm test`. */

export interface ProblemReport {
  id: string;
  at: string;
  kind: string;
  what: string;
  page: string;
  browser: string;
  email: string;
  fixed_at: string | null;
}

export const PROBLEM_REPORTS = "/v1/problem-reports";
export const MAX_REPORT_CHARS = 2000;

/** Still to fix, and fixed; each as they came, the newest first. */
export function byState(reports: readonly ProblemReport[]): { open: ProblemReport[]; fixed: ProblemReport[] } {
  return { open: reports.filter((r) => !r.fixed_at), fixed: reports.filter((r) => r.fixed_at) };
}

/** "Edge on Windows" of a user agent. Edge and Opera also say Chrome, and Chrome says Safari, so the order matters. */
export function browserName(agent: string): string {
  const browser = (
    [
      [/\bEdgA?\//, "Edge"],
      [/\bOPR\//, "Opera"],
      [/\bSamsungBrowser\//, "Samsung Internet"],
      [/\b(Firefox|FxiOS)\//, "Firefox"],
      [/\b(Chrome|CriOS)\//, "Chrome"],
      [/\bSafari\//, "Safari"],
    ] as const
  ).find(([mark]) => mark.test(agent))?.[1];
  const system = (
    [
      [/Android/, "Android"],
      [/iPhone|iPad/, "iPhone or iPad"],
      [/Windows/, "Windows"],
      [/Mac OS X|Macintosh/, "Mac"],
      [/Linux/, "Linux"],
    ] as const
  ).find(([mark]) => mark.test(agent))?.[1];
  return [browser, system].filter(Boolean).join(" on ");
}
