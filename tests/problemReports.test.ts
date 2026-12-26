/**
 * The problems students report (server/problemReports.ts), over real HTTP: who may send, read, mark and erase,
 * and that a report is on the disk before anyone is told it was sent.
 *
 *   npm test
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { COOKIE, identityOf, sign, subjectForEmail } from "../server/auth.ts";
import { MAX_A_DAY, ProblemReports, isProblemReports, problemReportRoutes } from "../server/problemReports.ts";
import { MAX_REPORT_CHARS, browserName, byState, type ProblemReport } from "../src/lib/problemReports.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const SECRET = "a secret for these tests, long enough to be one";
const STAFF = new Map([
  ["team@app.test", "admin"],
  ["officer@college.test", "placement_officer"],
] as const);
const cookie = (email: string) => `${COOKIE}=${sign(identityOf(email, STAFF), SECRET)}`;
const asha = "asha@college.test";
const ravi = "ravi@college.test";

const dir = mkdtempSync(join(tmpdir(), "reports-"));
const file = join(dir, "run", "problem_reports.json");
let clock = Date.parse("2026-12-26T10:00:00Z");

async function serve(path: string) {
  const routes = problemReportRoutes({ secret: SECRET, reports: new ProblemReports(path), now: () => clock });
  const server = createServer((req, res) => void routes(req, res).catch(() => res.writeHead(500).end("{}")));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/problem-reports`;
  const call = async (method: string, email: string | null, rest = "", body?: unknown) => {
    const res = await fetch(base + rest, {
      method,
      headers: { ...(email && { cookie: cookie(email) }), "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { call, close: () => new Promise((done) => server.close(done)) };
}

let app = await serve(file);
const said = { kind: "Something is broken", what: "  The mic button does nothing.\nI pressed it twice — कुछ नहीं हुआ  ", page: "/mock/1/live", browser: "UA" };

check("a stranger can't send", (await app.call("POST", null, "", said)).status, 401);
check("a student's report is kept", (await app.call("POST", asha, "", said)).status, 201);
check("an empty one is refused", (await app.call("POST", asha, "", { what: "   " })).status, 422);
check("it is on the disk", JSON.parse(readFileSync(file, "utf8")).length, 1);

check("a student can't read them", (await app.call("GET", asha)).status, 403);
check("nor can a college's staff", (await app.call("GET", "officer@college.test")).status, 403);
const listed = (await app.call("GET", "team@app.test")).body.reports as ProblemReport[];
check("the team reads what was said, as it was said", listed[0]!.what, said.what.trim());
check("and where, and who to answer", [listed[0]!.page, listed[0]!.email, listed[0]!.fixed_at], ["/mock/1/live", asha, null]);
check("without the student's id", "subject" in listed[0]!, false);

const forged = await app.call("POST", ravi, "", { what: "x".repeat(5000), email: asha, subject: subjectForEmail(asha) });
const second = ((await app.call("GET", "team@app.test")).body.reports as ProblemReport[])[0]!;
check("the sender comes from the session, and the newest is first", [forged.status, second.email], [201, ravi]);
check("a very long one is cut to what the box takes", second.what.length, MAX_REPORT_CHARS);
check("one too big to be a report is refused", (await app.call("POST", ravi, "", { what: "x".repeat(20_000) })).status, 422);

check("a student can't mark one fixed", (await app.call("POST", asha, `/${second.id}`, { fixed: true })).status, 403);
check("the team can", (await app.call("POST", "team@app.test", `/${second.id}`, { fixed: true })).body.fixed_at, "2026-12-26T10:00:00.000Z");
check("and open it again", (await app.call("POST", "team@app.test", `/${second.id}`, { fixed: false })).body.fixed_at, null);
check("not one that isn't there", (await app.call("POST", "team@app.test", "/nothing", { fixed: true })).status, 404);

for (let n = 0; n < MAX_A_DAY - 1; n++) await app.call("POST", asha, "", { what: `again ${n}` });
check("one person can't fill the list in a day", (await app.call("POST", asha, "", { what: "one more" })).status, 429);
check("and nobody else is stopped by it", (await app.call("POST", ravi, "", { what: "mine" })).status, 201);
clock += 86_400_001;
check("the next day they can", (await app.call("POST", asha, "", { what: "a new day" })).status, 201);

await app.close();
app = await serve(file);
check("they outlive a restart", (await app.call("GET", "team@app.test")).body.reports.length, MAX_A_DAY + 3);
check("nobody erases another student's", (await app.call("DELETE", ravi, `/candidate/${subjectForEmail(asha)}`)).status, 403);
check("a student erases their own", (await app.call("DELETE", asha, `/candidate/${subjectForEmail(asha)}`)).body.deleted, MAX_A_DAY + 1);
check("and only theirs", ((await app.call("GET", "team@app.test")).body.reports as ProblemReport[]).map((r) => r.email), [ravi, ravi]);
check("erasing nothing is not an error", (await app.call("DELETE", asha, `/candidate/${subjectForEmail(asha)}`)).status, 200);
await app.close();

writeFileSync(file, "{ half a file");
app = await serve(file);
check("a damaged file is an error, not an empty list", (await app.call("POST", asha, "", said)).status, 500);
check("and is not written over", readFileSync(file, "utf8"), "{ half a file");
await app.close();
rmSync(dir, { recursive: true, force: true });

check("only this path is ours", ["/v1/problem-reports", "/v1/problem-reports/x", "/v1/problem-reportsx", "/v1/problems"].map(isProblemReports), [true, true, false, false]);

const one = (id: string, fixed_at: string | null): ProblemReport => ({ id, at: "", kind: "", what: "", page: "", browser: "", email: "", fixed_at });
const split = byState([one("a", null), one("b", "2026-12-26"), one("c", null)]);
check("open and fixed are kept apart", [split.open.map((r) => r.id), split.fixed.map((r) => r.id)], [["a", "c"], ["b"]]);
const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
check("the browser in words", [
  browserName(`${chrome} Edg/141.0.0.0`),
  browserName(chrome),
  browserName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"),
  browserName("curl"),
], ["Edge on Windows", "Chrome on Windows", "Safari on iPhone or iPad", ""]);
