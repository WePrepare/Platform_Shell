/**
 * What students send, as an admin's news from Rovix (server/teamNews.ts), through the production server and over
 * real HTTP, with a stand-in for Rovix, M13 and M18.
 *
 *   npm test
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { COOKIE, identityOf, sign, subjectForEmail, verifyIdentity } from "../server/auth.ts";
import { createShell } from "../server/prod.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};
const listen = (server: Server) =>
  new Promise<number>((done) => server.listen(0, "127.0.0.1", () => done((server.address() as AddressInfo).port)));

const SECRET = "a secret for these tests, long enough to be one";
const ID_SECRET = "another secret for these tests, long enough to be one";
const STAFF = "team@app.test:admin,second@app.test:admin,officer@college.test:placement_officer";

/* ── the modules ───────────────────────────────────────────────────────── */

const asked: string[] = [];
let down = new Set<string>();
const update = { id: "0b1f0f3a-0000-4000-8000-000000000001", key: "update:1", title: "The platform was updated", created_at: "2026-12-26T09:00:00Z", read: false };
const answers: Record<string, unknown> = {
  "m21 GET /v1/rovix/feed?tz=330": { items: [update], unread: 1, added: 1 },
  "m21 POST /v1/rovix/feed/read-all": { items: [{ ...update, read: true }], unread: 0 },
  [`m21 POST /v1/rovix/feed/${update.id}/read`]: { ...update, read: true },
  // M13 writes UTC and doesn't say so.
  "m13 GET /v1/disputes/queue": { open: 1, disputes: [{ id: "d1", reason: "misread_my_answer", note: "I did say BFS.", created_at: "2026-12-26T08:00:00.123456" }] },
  "m18 GET /v1/integrity/appeals/queue": [{ id: "a1", statement: "My phone rang.", submitted_at: "2026-12-26T07:00:00+00:00" }],
};
const servers: Server[] = [];
const api: Record<string, number> = {};
for (const mod of ["m21", "m13", "m18"]) {
  const server = createServer((req, res) => {
    const who = verifyIdentity(req.headers["x-identity"] as string | undefined, ID_SECRET);
    asked.push(`${mod} ${req.method} ${req.url} as ${who?.role ?? "nobody"}`);
    const body = down.has(mod) ? undefined : answers[`${mod} ${req.method} ${req.url}`];
    res.writeHead(down.has(mod) ? 500 : body ? 200 : 404, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body ?? { detail: "no" }));
  });
  servers.push(server);
  api[mod] = await listen(server);
}

/* ── the shell ─────────────────────────────────────────────────────────── */

const root = mkdtempSync(join(tmpdir(), "team-news-"));
writeFileSync(join(root, "index.html"), "<!doctype html><title>app</title>");
const start = async () => {
  const server = createShell({
    dist: root,
    routes: { api, owner: { rovix: "m21", disputes: "m13", integrity: "m18" }, screenOwner: {} },
    secret: SECRET,
    identitySecret: ID_SECRET,
    staff: STAFF,
    domains: "*",
    deliver: () => undefined,
    auditToken: undefined,
    problemReportsFile: join(root, "run", "problem_reports.json"),
    teamNewsFile: join(root, "run", "team_news.json"),
  });
  const port = await listen(server);
  const call = async (method: string, email: string, path: string, body?: unknown) => {
    const staff = new Map(STAFF.split(",").map((s) => s.split(":") as [string, "admin"]));
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { cookie: `${COOKIE}=${sign(identityOf(email, staff), SECRET)}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { call, close: () => new Promise((done) => (server.close(done), server.closeAllConnections())) };
};
let app = await start();
const team = "team@app.test";
const asha = "asha@college.test";
const feed = async (email = team) => (await app.call("GET", email, "/v1/rovix/feed?tz=330")).body as { items: any[]; unread: number; added?: number };

const long = "The mic does nothing. ".repeat(40);
await app.call("POST", asha, "/v1/problem-reports", { kind: "Something is broken", what: long, page: "/mock/1/live" });

const first = await feed();
check("everything students sent is there, newest first, with Rovix's own", first.items.map((i) => i.title), [
  "From a student: something is broken",
  "The platform was updated",
  "From a student: a mark they disagree with",
  "From a student: an integrity flag they contest",
]);
check("all of it unread, and Rovix's other fields kept", [first.unread, first.added], [4, 1]);
const [report, , dispute, appeal] = first.items;
check("a report opens the page it is dealt with on", [report.link, dispute.link, appeal.link], ["/analysis", "/disputes", "/integrity/review"]);
check("a broken thing is a warning", [report.level, dispute.level], ["warning", "info"]);
check("a long one is cut", [report.body.length, report.body.endsWith("…")], [400, true]);
check("a dispute says why, in words", dispute.body, "Misread my answer. I did say BFS.");
check("and when, as UTC", dispute.created_at, "2026-12-26T08:00:00.123Z");
check("no email or student id is in it", JSON.stringify(first).includes(asha) || JSON.stringify(first).includes(subjectForEmail(asha)), false);
check("the modules are asked as the admin, signed", asked.every((a) => a.endsWith("as admin")), true);

await app.call("POST", team, `/v1/rovix/feed/${report.id}/read`);
let now = await feed();
check("one read stays, read", [now.items[0].read, now.unread], [true, 3]);
check("another admin has not read it", (await feed("second@app.test")).unread, 4);
check("one of Rovix's own goes to Rovix", (await app.call("POST", team, `/v1/rovix/feed/${update.id}/read`)).body.key, "update:1");

await app.call("DELETE", team, `/v1/rovix/feed/${dispute.id}`);
now = await feed();
check("a dismissed one is gone", now.items.some((i) => i.id === dispute.id), false);
const all = await app.call("POST", team, "/v1/rovix/feed/read-all");
check("read all reads both", [all.body.unread, all.body.items.length, all.body.items.every((i: any) => i.read)], [0, 3, true]);
now = await feed();
check("and still after another look", now.items.filter((i) => i.id !== update.id).map((i) => i.read), [true, true]);
check("a dismissed one stays gone after read all", now.items.some((i) => i.id === dispute.id), false);

await app.close();
app = await start();
check("what was read outlives a restart", (await feed()).items.find((i) => i.id === report.id)?.read, true);

asked.length = 0;
const student = await feed(asha);
check("a student's news is Rovix's alone", [student.items.length, asked.map((a) => a.split(" ")[0])], [1, ["m21"]]);
check("so is a college's staff's", (await feed("officer@college.test")).items.length, 1);

await app.call("POST", team, `/v1/problem-reports/${report.id.replace("report-", "")}`, { fixed: true });
check("a report marked as fixed is no longer news", (await feed("second@app.test")).items.some((i) => i.id === report.id), false);
await app.call("POST", asha, "/v1/problem-reports", { kind: "An idea", what: "Bank jobs" });
check("a new one is", (await feed("second@app.test")).items[0].title, "From a student: an idea");
await app.call("DELETE", asha, `/v1/problem-reports/candidate/${subjectForEmail(asha)}`);
check("and goes when the student deletes everything", (await feed("second@app.test")).items.some((i) => i.id.startsWith("report-")), false);

console.error = () => undefined;
down = new Set(["m13"]);
check("a module that is down costs only its own news", (await feed("second@app.test")).items.map((i) => i.id), [update.id, "appeal-a1"]);
down = new Set(["m21"]);
check("Rovix's own failure goes back as it is", (await app.call("GET", team, "/v1/rovix/feed?tz=330")).status, 500);
await new Promise((done) => (servers[0]!.close(done), servers[0]!.closeAllConnections()));
check("and Rovix gone is try again", (await app.call("GET", team, "/v1/rovix/feed?tz=330")).status, 503);

await app.close();
for (const server of servers.slice(1)) server.close();
rmSync(root, { recursive: true, force: true });
