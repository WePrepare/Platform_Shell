/**
 * Who is using the app, for the team (the owner, 26 Dec 2026: "is there a way to see if a user is active").
 *
 * Every signed-in request already passes through this server, so it notes who sent it, when, and from which page.
 * Not what was asked or answered: a page's name and the minutes on it. The team itself is not counted.
 *
 *   GET    /v1/activity                    the team (admin)
 *   DELETE /v1/activity/candidate/<id>     the student's own, for "Delete everything"
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import type { Identity } from "./auth.ts";

export const ACTIVITY = "/v1/activity";
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
/** Someone who has not been back for this long is forgotten. */
const KEEP_MS = 90 * 24 * HOUR_MS;
const MAX_KEPT = 5000;
/** At most one write in this long: losing half a minute to a restart costs nothing. */
const SAVE_EVERY_MS = 30_000;
/** Asked on a timer by any page left open, so it does not mean anyone is there. */
const ON_A_TIMER = ["/v1/rovix/feed"];

interface Person {
  email: string;
  role: string;
  first: number;
  last: number;
  page: string;
  /** Different minutes in which they did something, in all and by page. */
  minutes: number;
  pages: Record<string, number>;
  /** The same by hour (hours since 1970), for the last day only. */
  hours: Record<string, number>;
}

/** "/mock/library" of a page's address: its words, and never an id in it. */
export function pageOf(referer: string | undefined): string {
  let path: string;
  try {
    path = new URL(referer ?? "").pathname;
  } catch {
    return "";
  }
  const words: string[] = [];
  for (const part of path.split("/").filter(Boolean)) {
    if (words.length === 2 || part.length > 24 || !/^[a-z]+(-[a-z]+)*$/.test(part)) break;
    words.push(part);
  }
  return `/${words.join("/")}`;
}

export class Activity {
  private readonly file: string | null;
  private people: Map<string, Person> | null = null;
  private saving: NodeJS.Timeout | null = null;
  /** Someone who deleted everything is not noted again in the session they did it from. */
  private readonly gone = new Map<string, number>();

  /** Without a file it lasts as long as the process, which is only for tests. */
  constructor(file: string | null) {
    this.file = file;
  }

  private all(): Map<string, Person> {
    if (this.people) return this.people;
    let read: unknown = {};
    try {
      if (this.file) read = JSON.parse(readFileSync(this.file, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("[shell] activity could not be read, so it starts again:", error);
    }
    return (this.people = new Map(Object.entries((read ?? {}) as Record<string, Person>)));
  }

  /** Never throws: a request is not worth failing over a note about it. */
  note(who: Identity, path: string, referer: string | undefined, now = Date.now()): void {
    if (who.role === "admin" || ON_A_TIMER.includes(path)) return;
    if (who.exp <= (this.gone.get(who.subject) ?? 0)) return;
    const all = this.all();
    const page = pageOf(referer);
    const known = all.get(who.subject);
    const person = known ?? { email: who.email, role: who.role, first: now, last: 0, page: "", minutes: 0, pages: {}, hours: {} };
    if (Math.floor(person.last / MINUTE_MS) !== Math.floor(now / MINUTE_MS)) {
      const hour = Math.floor(now / HOUR_MS);
      person.minutes += 1;
      if (page) person.pages[page] = (person.pages[page] ?? 0) + 1;
      person.hours = Object.fromEntries(Object.entries(person.hours).filter(([h]) => Number(h) > hour - 24));
      person.hours[hour] = (person.hours[hour] ?? 0) + 1;
    } else if (page && !(page in person.pages)) {
      person.pages[page] = 1;
    }
    person.last = now;
    person.role = who.role;
    if (page) person.page = page;
    all.set(who.subject, person);
    this.saveSoon();
  }

  private saveSoon(): void {
    if (!this.file || this.saving) return;
    this.saving = setTimeout(() => this.save(), SAVE_EVERY_MS);
    this.saving.unref();
  }

  save(now = Date.now()): void {
    if (this.saving) clearTimeout(this.saving);
    this.saving = null;
    const kept = [...this.all()].filter(([, p]) => now - p.last < KEEP_MS).sort((a, b) => b[1].last - a[1].last).slice(0, MAX_KEPT);
    this.people = new Map(kept);
    if (!this.file) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify(Object.fromEntries(kept)), { mode: 0o600 });
      renameSync(`${this.file}.tmp`, this.file);
    } catch (error) {
      console.error("[shell] activity could not be saved:", error);
    }
  }

  /** On the disk before it answers, unlike a note: "deleted" has to be true. */
  erase(subject: string, until: number): number {
    const had = this.all().delete(subject);
    this.gone.set(subject, until);
    if (had) this.save();
    return had ? 1 : 0;
  }

  /** The last here first. Without anyone's id, which is of no use on a page. */
  shown(now = Date.now()) {
    const since = Math.floor(now / HOUR_MS) - 24;
    return [...this.all().values()]
      .sort((a, b) => b.last - a.last)
      .map((p) => ({
        email: p.email,
        role: p.role,
        first: new Date(p.first).toISOString(),
        last: new Date(p.last).toISOString(),
        page: p.page,
        minutes: p.minutes,
        minutes_day: Object.entries(p.hours).reduce((sum, [h, n]) => (Number(h) > since ? sum + n : sum), 0),
        pages: Object.entries(p.pages).sort((a, b) => b[1] - a[1]).map(([path, minutes]) => ({ path, minutes })),
      }));
  }
}

export const isActivity = (path: string): boolean => path === ACTIVITY || path.startsWith(`${ACTIVITY}/`);

export function activityAnswer(
  activity: Activity,
  who: Identity,
  method: string,
  path: string,
  /** Everyone who has signed in, the team left out: most registered before any of this was noted. */
  registered: () => string[],
): { status: number; body: unknown } {
  const own = /^candidate\/([\w-]+)$/.exec(path.slice(ACTIVITY.length + 1))?.[1];
  const team = who.role === "admin";
  if (own && method === "DELETE") {
    if (own !== who.subject && !team) return { status: 403, body: { detail: "Only your own." } };
    return { status: 200, body: { deleted: activity.erase(own, own === who.subject ? who.exp : 0) } };
  }
  if (!team) return { status: 403, body: { detail: "Only the WePrepare team sees this." } };
  if (path === ACTIVITY && method === "GET") {
    const people = activity.shown();
    const here = new Set(people.map((p) => p.email));
    return { status: 200, body: { now: new Date().toISOString(), people, registered: registered().filter((email) => !here.has(email)) } };
  }
  return { status: 405, body: { detail: "Method not allowed." } };
}
