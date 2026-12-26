/**
 * Rovix tells the team what students have sent (the owner, 26 Dec 2026): each problem they reported, each mark they
 * disagree with and each integrity flag they contest is a piece of news of its own for an admin, until it is dealt
 * with. Rovix's own rules only count two queues a day.
 *
 * It is added here, on the way through, and not in Rovix (M21): the reports are kept by this server, and a copy in
 * another module would outlive a student's "Delete everything". So nothing is stored but what each admin has read or
 * dismissed. A report marked as fixed, or a dispute decided, is simply not in the next answer.
 *
 *   GET    /v1/rovix/feed              Rovix's own news with these in it, newest first
 *   POST   /v1/rovix/feed/read-all     both
 *   POST   /v1/rovix/feed/<id>/read    these only; any other id is Rovix's
 *   DELETE /v1/rovix/feed/<id>         the same
 *
 * Only in the production server (prod.ts): the dev server passes Rovix's feed through as it is.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import type { Identity } from "./auth.ts";
import type { ProblemReport } from "./problemReports.ts";

const FEED = "/v1/rovix/feed";
/** The newest of each kind. The pages hold the rest. */
const MOST = 30;
const WORDS = 400;

/** An item of Rovix's feed (Rovix `feed.py`, `view`). */
export interface NewsItem {
  id: string;
  key: string;
  kind: string;
  level: "info" | "warning";
  title: string;
  body: string;
  link: string;
  reaction: string | null;
  source: string;
  data: Record<string, never>;
  created_at: string;
  read: boolean;
}

export interface Answer {
  status: number;
  body: unknown;
}

/** Ask a module as this admin. Rejects when it can't be reached. */
export type Ask = (who: Identity, mod: string, method: string, path: string) => Promise<Answer>;

type State = "read" | "gone";
type Row = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** Modules write UTC, some without saying so, and a browser would read that as its own time. */
function utc(value: unknown): string {
  const said = text(value);
  const at = new Date(/(Z|[+-]\d\d:?\d\d)$/.test(said) ? said : `${said}Z`);
  return Number.isNaN(at.getTime()) ? new Date(0).toISOString() : at.toISOString();
}

function item(id: string, title: string, words: string, link: string, at: unknown, level: NewsItem["level"] = "info"): NewsItem {
  const body = words.length > WORDS ? `${words.slice(0, WORDS - 1)}…` : words;
  return {
    id, key: id, kind: "from_students", level, title: `From a student: ${title}`, body, link,
    reaction: "thinking", source: "app", data: {}, created_at: utc(at), read: false,
  };
}

export const fromReport = (r: ProblemReport): NewsItem => {
  const kind = r.kind.charAt(0).toLowerCase() + r.kind.slice(1);
  return item(`report-${r.id}`, kind, r.what, "/analysis", r.at, kind === "something is broken" ? "warning" : "info");
};

/** "Misread my answer", from the stored "misread_my_answer". */
const inWords = (code: string) => code.charAt(0).toUpperCase() + code.slice(1).replaceAll("_", " ");

const fromDispute = (d: Row): NewsItem =>
  item(`dispute-${text(d.id)}`, "a mark they disagree with", [inWords(text(d.reason)), text(d.note)].filter(Boolean).join(". "), "/disputes", d.created_at);

const fromAppeal = (a: Row): NewsItem =>
  item(`appeal-${text(a.id)}`, "an integrity flag they contest", text(a.statement), "/integrity/review", a.submitted_at);

const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((v): v is Row => typeof v === "object" && v !== null && text((v as Row).id) !== "") : []);

/** What each admin has read or dismissed. Losing it costs a few items read twice, so a damaged file starts again. */
class Seen {
  private readonly file: string | null;
  private kept: Record<string, Record<string, State>> | null = null;

  constructor(file: string | null) {
    this.file = file;
  }

  private all(): Record<string, Record<string, State>> {
    if (this.kept) return this.kept;
    let read: unknown;
    try {
      read = this.file ? JSON.parse(readFileSync(this.file, "utf8")) : null;
    } catch {
      read = null;
    }
    return (this.kept = read && typeof read === "object" && !Array.isArray(read) ? (read as Record<string, Record<string, State>>) : {});
  }

  of(subject: string): Record<string, State> {
    const all = this.all();
    return Object.hasOwn(all, subject) ? all[subject]! : {};
  }

  mark(subject: string, ids: readonly string[], state: State): void {
    const before = this.of(subject);
    const next = { ...before };
    for (const id of ids) if (next[id] !== "gone") next[id] = state;
    // Old ones are dealt with long before this many have come.
    const mine = Object.fromEntries(Object.entries(next).slice(-1000));
    const all = { ...this.all(), [subject]: mine };
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify(all), { mode: 0o600 });
      renameSync(`${this.file}.tmp`, this.file);
    }
    this.kept = all;
  }
}

/** Whether to look here at all: only an admin's news has anything of ours in it. */
export const isTeamNews = (who: Identity, path: string): boolean => who.role === "admin" && (path === FEED || path.startsWith(`${FEED}/`));

/** One of ours: `report-<uuid>`, and the same for the other two. Rovix's own ids are bare uuids. */
const OURS = /^(?:report|dispute|appeal)-[\w-]{1,80}$/;

export function teamNews(options: { reports: () => ProblemReport[]; ask: Ask; file: string | null }) {
  const seen = new Seen(options.file);

  async function waiting(who: Identity): Promise<NewsItem[]> {
    const list = async (mod: string, path: string, from: (body: unknown) => NewsItem[]) => {
      const answer = await options.ask(who, mod, "GET", path);
      if (answer.status !== 200) throw new Error(`${mod} answered ${answer.status}`);
      return from(answer.body);
    };
    const found = await Promise.allSettled([
      (async () => options.reports().filter((r) => !r.fixed_at).map(fromReport))(),
      list("m13", "/v1/disputes/queue", (body) => rows((body as Row | null)?.disputes).map(fromDispute)),
      list("m18", "/v1/integrity/appeals/queue", (body) => rows(body).map(fromAppeal)),
    ]);
    const state = seen.of(who.subject);
    return found.flatMap((one) => {
      // One list that can't be read is news that waits, not a feed that fails.
      if (one.status === "rejected") {
        console.error("[shell] the team's news:", one.reason instanceof Error ? one.reason.message : one.reason);
        return [];
      }
      return one.value
        .filter((i) => state[i.id] !== "gone")
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, MOST)
        .map((i) => ({ ...i, read: state[i.id] === "read" }));
    });
  }

  /** Rovix's own list with ours in it. An answer that isn't a feed goes back as it came. */
  function together(feed: Answer, ours: NewsItem[]): Answer {
    const body = feed.body as { items?: unknown; unread?: unknown } | null;
    if (feed.status !== 200 || !body || !Array.isArray(body.items)) return feed;
    const items = [...ours, ...(body.items as NewsItem[])].sort((a, b) => utc(b.created_at).localeCompare(utc(a.created_at)));
    const unread = (typeof body.unread === "number" ? body.unread : 0) + ours.filter((i) => !i.read).length;
    return { status: 200, body: { ...body, items, unread } };
  }

  /** The answer, or null when this request isn't ours and goes to Rovix untouched. `url` keeps its query. */
  return async (who: Identity, method: string, url: string): Promise<Answer | null> => {
    const path = url.split("?")[0]!;
    if (!isTeamNews(who, path)) return null;

    if (path === FEED && method === "GET") {
      const [feed, ours] = await Promise.all([options.ask(who, "m21", "GET", url), waiting(who)]);
      return together(feed, ours);
    }
    if (path === `${FEED}/read-all` && method === "POST") {
      const ours = await waiting(who);
      if (ours.length) seen.mark(who.subject, ours.map((i) => i.id), "read");
      return together(await options.ask(who, "m21", "POST", url), ours.map((i) => ({ ...i, read: true })));
    }
    const [id = "", act] = path.slice(FEED.length + 1).split("/");
    if (!OURS.test(id)) return null;
    if (act === "read" && method === "POST") {
      seen.mark(who.subject, [id], "read");
      return { status: 200, body: { id, read: true } };
    }
    if (act === undefined && method === "DELETE") {
      seen.mark(who.subject, [id], "gone");
      return { status: 200, body: { ok: true } };
    }
    return { status: 404, body: { detail: "Not found." } };
  };
}
