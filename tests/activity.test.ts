/**
 * Who is using the app (server/activity.ts, src/lib/activity.ts): what is noted, what is not, and who may see it.
 *
 *   npm test
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Activity, pageOf } from "../server/activity.ts";
import { COOKIE, identityOf, sign, staffList } from "../server/auth.ts";
import { createShell } from "../server/prod.ts";
import { ago, placeName, spent, tally, tried, type Person } from "../src/lib/activity.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

/* ── what is noted ─────────────────────────────────────────────────────── */

const at = (path: string) => `https://app.test${path}`;
check("a page inside a page", pageOf(at("/mock/library?x=1")), "/mock/library");
check("an id is left out", pageOf(at("/mock/4d6f8a0c-1111-4000-8000-000000000001/notes")), "/mock");
check("so is a word with a number in it", pageOf(at("/companies/tcs2026")), "/companies");
check("the first page", pageOf(at("/")), "/");
check("no page given", pageOf(undefined), "");

const staff = staffList("team@app.test:admin,officer@college.test:placement_officer");
const T = Date.parse("2026-12-26T13:00:05Z");
const MIN = 60_000;
const asha = identityOf("asha@student.test", staff, T);
const ravi = identityOf("ravi@student.test", staff, T);
const team = identityOf("team@app.test", staff, T);

const dir = mkdtempSync(join(tmpdir(), "activity-"));
const file = join(dir, "run", "activity.json");
const kept = new Activity(file);
kept.note(asha, "/v1/interviews", at("/mock"), T);
kept.note(asha, "/v1/interviews", at("/mock"), T + 10_000);
kept.note(asha, "/v1/resumes", at("/resume"), T + 20_000);
kept.note(asha, "/v1/interviews", at("/mock"), T + MIN);
kept.note(ravi, "/v1/goals", at("/goals"), T + 2 * MIN);
kept.note(team, "/v1/goals", at("/goals"), T + 3 * MIN);
kept.note(asha, "/v1/rovix/feed", at("/mock"), T + 9 * MIN);
const [first, second, ...others] = kept.shown(T + 9 * MIN);
check("the last here comes first", [first!.email, second!.email, others.length], ["ravi@student.test", "asha@student.test", 0]);
check("minutes, not requests", second!.minutes, 2);
check("a page opened within the same minute is still noted", second!.pages, [{ path: "/mock", minutes: 2 }, { path: "/resume", minutes: 1 }]);
check("a page left open is not someone using it", second!.last, new Date(T + MIN).toISOString());
check("nobody's id is given out", JSON.stringify(kept.shown(T)).includes(asha.subject), false);

const DAY = 24 * 60 * MIN;
kept.note(asha, "/v1/interviews", at("/mock"), T + 2 * DAY);
check("the last day is counted on its own", kept.shown(T + 2 * DAY).map((p) => [p.minutes, p.minutes_day]), [[3, 1], [1, 0]]);

kept.save(T + 2 * DAY);
check("it outlives a restart", new Activity(file).shown(T + 2 * DAY).map((p) => p.email), ["asha@student.test", "ravi@student.test"]);
kept.erase(asha.subject, asha.exp);
check("deleted from the disk too", readFileSync(file, "utf8").includes("asha"), false);
kept.note(asha, "/v1/goals", at("/goals"), T + 2 * DAY);
check("and not noted again in the session it was deleted from", kept.shown(T + 2 * DAY).length, 1);
kept.note({ ...asha, exp: asha.exp + 60 }, "/v1/goals", at("/goals"), T + 2 * DAY);
check("but noted when they sign in again", kept.shown(T + 2 * DAY).length, 2);
kept.save(T + 92 * DAY + MIN);
check("forgotten after 90 days away", kept.shown(T).length, 0);
writeFileSync(file, "{ not json");
const said = console.error;
console.error = () => undefined;
check("a broken file starts again instead of failing", new Activity(file).shown(T), []);
console.error = said;

/* ── the page ──────────────────────────────────────────────────────────── */

const places = [
  { to: "/", label: "Today" },
  { to: "/mock", label: "Mock interview", match: ["/answers"] },
  { to: "/mock/library", label: "Question library" },
  { to: "/resume", label: "Resume", match: "/resumes" },
];
check("the closest place", ["/mock", "/mock/library", "/answers", "/resumes", "/mockery"].map((p) => placeName(p, places)), ["Mock interview", "Question library", "Mock interview", "Resume", ""]);
const person = (last: string, pages: string[]): Person => ({
  email: "a@b.c", role: "student", first: last, last, page: "/", minutes: 1, minutes_day: 1, pages: pages.map((path) => ({ path, minutes: 1 })),
});
check("what they opened, once each and without Today", tried(person("2026-12-26T13:00:00Z", ["/", "/answers", "/mock", "/resume", "/odd"]), places), ["Mock interview", "Resume"]);
const now = "2026-12-26T13:04:00Z";
check("active, and in the last day", tally([person("2026-12-26T13:00:00Z", []), person("2026-12-26T09:00:00Z", []), person("2026-12-20T09:00:00Z", [])], now), { active: 1, day: 2 });
check("how long ago", [30_000, 59 * MIN, 60 * MIN, 5 * 60 * MIN, DAY, 3 * DAY].map(ago), ["1 min ago", "59 min ago", "1 hour ago", "5 hours ago", "1 day ago", "3 days ago"]);
check("how long", [1, 59, 60, 95].map(spent), ["1 min", "59 min", "1 h", "1 h 35 min"]);

/* ── over real HTTP ────────────────────────────────────────────────────── */

const module_ = createServer((_req, res) => res.writeHead(200, { "Content-Type": "application/json" }).end("{}"));
await new Promise<void>((done) => module_.listen(0, "127.0.0.1", done));
// Two who signed in before anything was noted, one of the team, and a count of replaced codes.
writeFileSync(join(dir, "owners.json"), JSON.stringify({ aa: "asha@student.test", "emailed:bb": "old@student.test", "seen:cc": "old@student.test", "seen:dd": "team@app.test", "renewed:ee": "2" }));
writeFileSync(join(dir, "index.html"), "<!doctype html><title>app</title>");
const SECRET = "a secret for these tests, long enough to be one";
const shell = createShell({
  dist: dir,
  routes: { api: { m06: (module_.address() as AddressInfo).port }, owner: { interviews: "m06" }, screenOwner: {} },
  secret: SECRET,
  staff: "team@app.test:admin,officer@college.test:placement_officer",
  domains: "*",
  deliver: () => undefined,
  testOwnersFile: join(dir, "owners.json"),
  auditToken: undefined,
});
await new Promise<void>((done) => shell.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${(shell.address() as AddressInfo).port}`;
const as = async (email: string, method: string, path: string, page = "/mock") => {
  const cookie = email ? { cookie: `${COOKIE}=${sign(identityOf(email, staff), SECRET)}` } : {};
  const answer = await fetch(base + path, { method, headers: { ...cookie, referer: base + page } as Record<string, string> });
  return { status: answer.status, body: (await answer.json()) as { people?: Person[]; registered?: string[]; deleted?: number } };
};

await as("asha@student.test", "GET", "/v1/interviews");
check("a stranger", (await as("", "GET", "/v1/activity")).status, 401);
check("a student", (await as("asha@student.test", "GET", "/v1/activity")).status, 403);
check("a college's staff", (await as("officer@college.test", "GET", "/v1/activity")).status, 403);
const seen = await as("team@app.test", "GET", "/v1/activity");
check("the team sees who was here", seen.body.people?.map((p) => [p.email, p.page]), [["asha@student.test", "/mock"]]);
check("and who else has registered, without the team", seen.body.registered, ["old@student.test"]);
check("nobody deletes another's", (await as("asha@student.test", "DELETE", `/v1/activity/candidate/${ravi.subject}`)).status, 403);
check("a student deletes their own", (await as("asha@student.test", "DELETE", `/v1/activity/candidate/${asha.subject}`)).body, { deleted: 1 });
check("and it is gone", (await as("team@app.test", "GET", "/v1/activity")).body.people, []);
check("nothing else is answered here", (await as("team@app.test", "POST", "/v1/activity")).status, 405);

shell.close();
module_.close();
shell.closeAllConnections();
module_.closeAllConnections();
rmSync(dir, { recursive: true, force: true });
