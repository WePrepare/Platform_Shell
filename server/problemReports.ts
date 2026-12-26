/**
 * What students tell us is wrong, kept where the team can read it (26 Dec 2026).
 *
 * "Report a problem" opened the student's own email app, so a report reached nobody unless they had one set up
 * and pressed send there, and the team had no list. The shell keeps them itself, beside the sign-in records it
 * already keeps in `.run/` (which the nightly backup takes): no module owns a complaint about the whole app.
 *
 *   POST   /v1/problem-reports                    anyone signed in
 *   GET    /v1/problem-reports                    the team (admin): a college's staff is not who a student writes to
 *   POST   /v1/problem-reports/<id>               the team: {"fixed": true | false}
 *   DELETE /v1/problem-reports/candidate/<id>     the student's own, for "Delete everything"
 *
 * Who wrote it comes from the signed session, never from the request.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname } from "node:path";

import { cookieValue, verify } from "./auth.ts";
import { readJson, sendJson } from "./door.ts";

export const PROBLEM_REPORTS = "/v1/problem-reports";
export const MAX_WORDS_CHARS = 2000;
/** One person, in 24 hours. */
export const MAX_A_DAY = 20;
/** All of them. Past this the file would be a way to fill the disk, so new ones are refused, never old ones dropped. */
const MAX_KEPT = 5000;
const DAY_MS = 86_400_000;

export interface ProblemReport {
  id: string;
  at: string;
  kind: string;
  what: string;
  /** The page they came to Help from. */
  page: string;
  browser: string;
  /** The student's id, so their reports go when they delete everything. */
  subject: string;
  /** To write back to. Empty for a guest. */
  email: string;
  fixed_at: string | null;
}

export class ProblemReports {
  private readonly file: string | null;
  private kept: ProblemReport[] | null = null;

  /** Without a file they last as long as the process, which is only for tests. */
  constructor(file: string | null) {
    this.file = file;
  }

  /** Throws when the file is there and can't be read: starting again from nothing would write over it. */
  all(): ProblemReport[] {
    if (this.kept) return this.kept;
    let raw = "[]";
    try {
      if (this.file) raw = readFileSync(this.file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const read: unknown = JSON.parse(raw);
    if (!Array.isArray(read)) throw new Error("the problem reports file is not a list");
    return (this.kept = read as ProblemReport[]);
  }

  /** In memory only once it is on the disk, so nobody is told "sent" about a report that was not kept. */
  private save(next: ProblemReport[]): void {
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(`${this.file}.tmp`, JSON.stringify(next, null, 1), { mode: 0o600 });
      renameSync(`${this.file}.tmp`, this.file);
    }
    this.kept = next;
  }

  add(report: Omit<ProblemReport, "id" | "at" | "fixed_at">, now = Date.now()): "ok" | "too-many" | "full" {
    const all = this.all();
    if (all.length >= MAX_KEPT) return "full";
    const today = all.filter((r) => r.subject === report.subject && now - Date.parse(r.at) < DAY_MS);
    if (today.length >= MAX_A_DAY) return "too-many";
    this.save([...all, { id: randomUUID(), at: new Date(now).toISOString(), ...report, fixed_at: null }]);
    return "ok";
  }

  mark(id: string, fixed: boolean, now = Date.now()): ProblemReport | null {
    const all = this.all();
    const found = all.find((r) => r.id === id);
    if (!found) return null;
    const next = { ...found, fixed_at: fixed ? (found.fixed_at ?? new Date(now).toISOString()) : null };
    this.save(all.map((r) => (r.id === id ? next : r)));
    return next;
  }

  /** Every report by this student. Nothing to erase is not an error. */
  erase(subject: string): number {
    const all = this.all();
    const left = all.filter((r) => r.subject !== subject);
    if (left.length < all.length) this.save(left);
    return all.length - left.length;
  }
}

const text = (value: unknown, most: number): string => (typeof value === "string" ? value.trim().slice(0, most) : "");

/** Whether a URL is one of these, before the proxy looks for a module that owns it. */
export const isProblemReports = (path: string): boolean => path === PROBLEM_REPORTS || path.startsWith(`${PROBLEM_REPORTS}/`);

export function problemReportRoutes(options: {
  secret: string;
  /** Shared with whoever else reads them (teamNews.ts): two of these on one file would write over each other. */
  reports: ProblemReports;
  now?: () => number;
}): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const { reports } = options;
  const now = options.now ?? Date.now;

  return async (req, res) => {
    const who = verify(cookieValue(req.headers.cookie), options.secret);
    if (!who) return sendJson(res, 401, { detail: "Sign in first." });
    const path = (req.url ?? "").split("?")[0]!;
    const rest = path.slice(PROBLEM_REPORTS.length + 1);
    const team = who.role === "admin";

    if (!rest && req.method === "POST") {
      req.setEncoding("utf8");
      const body = await readJson(req, 16_384);
      const what = text(body.what, MAX_WORDS_CHARS);
      if (!what) return sendJson(res, 422, { detail: "Write what happened first." });
      const kept = reports.add(
        {
          kind: text(body.kind, 60) || "Something is broken",
          what,
          page: text(body.page, 200),
          browser: text(body.browser, 300),
          subject: who.subject,
          email: who.email,
        },
        now(),
      );
      if (kept === "too-many") return sendJson(res, 429, { detail: "That's a lot of reports for one day. Send the next one tomorrow." });
      if (kept === "full") return sendJson(res, 503, { detail: "Reports can't be saved just now." });
      return sendJson(res, 201, { sent: true });
    }

    const own = /^candidate\/([\w-]+)$/.exec(rest)?.[1];
    if (own && req.method === "DELETE") {
      if (own !== who.subject && !team) return sendJson(res, 403, { detail: "Only your own reports." });
      return sendJson(res, 200, { deleted: reports.erase(own) });
    }

    if (!team) return sendJson(res, 403, { detail: "Only the WePrepare team reads these." });
    if (!rest && req.method === "GET") {
      // The student's id is of no use on a page, so it stays here. Newest first.
      return sendJson(res, 200, { reports: reports.all().map(({ subject: _subject, ...shown }) => shown).reverse() });
    }
    if (/^[\w-]+$/.test(rest) && req.method === "POST") {
      const body = await readJson(req);
      if (typeof body.fixed !== "boolean") return sendJson(res, 422, { detail: "Say whether it is fixed." });
      const marked = reports.mark(rest, body.fixed, now());
      if (!marked) return sendJson(res, 404, { detail: "That report isn't here any more." });
      return sendJson(res, 200, { id: marked.id, fixed_at: marked.fixed_at });
    }
    return sendJson(res, 405, { detail: "Method not allowed." });
  };
}
