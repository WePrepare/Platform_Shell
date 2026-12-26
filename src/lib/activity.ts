/** Who is using the app, as the team's page reads it (server/activity.ts). Free of imports, so it runs under `npm test`. */

export interface Person {
  email: string;
  role: string;
  first: string;
  last: string;
  page: string;
  minutes: number;
  minutes_day: number;
  pages: { path: string; minutes: number }[];
}

export interface Place {
  to: string;
  label: string;
  match?: string | string[];
}

export const ACTIVITY = "/v1/activity";
/** Someone reading, or speaking a long answer, asks the server for nothing meanwhile. */
export const NOW_MS = 5 * 60_000;
const DAY_MS = 86_400_000;

/** Times are compared with the server's clock, not with this computer's. */
export const sinceMs = (person: Person, now: string): number => Math.max(0, Date.parse(now) - Date.parse(person.last));

export function tally(people: readonly Person[], now: string): { active: number; day: number } {
  const within = (ms: number) => people.filter((p) => sinceMs(p, now) < ms).length;
  return { active: within(NOW_MS), day: within(DAY_MS) };
}

export function ago(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

export function spent(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}

/** A page's own name in the menu: the closest place its address is under. "" when no place holds it. */
export function placeName(path: string, places: readonly Place[]): string {
  let best = { length: 0, label: "" };
  for (const { to, label, match } of places) {
    for (const root of [to, ...(match === undefined ? [] : Array.isArray(match) ? match : [match])]) {
      const holds = path === root || (root !== "/" && path.startsWith(`${root}/`));
      if (holds && root.length > best.length) best = { length: root.length, label };
    }
  }
  return best.label;
}

/** What they opened, by name, the longest spent first. */
export function tried(person: Person, places: readonly Place[]): string[] {
  return [...new Set(person.pages.map((p) => (p.path === "/" ? "" : placeName(p.path, places))).filter(Boolean))];
}
