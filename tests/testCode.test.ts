/**
 * Testing codes (server/auth.ts, 21 Dec 2026): invite codes that belong to the
 * first email that uses them, or one shared code; never staff, only allowed
 * domains, only until the end date. Real HTTP through the door (server/door.ts).
 *
 *   npm test
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { TestCodeOwners, identityOf, matchTestCode, sign, subjectForEmail, testCodeFrom, type TestCode } from "../server/auth.ts";
import { signInRoutes } from "../server/door.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

/* ── reading the settings ──────────────────────────────────────────────── */

const UNTIL = "2027-01-01T00:00:00+05:30";
check("off when nothing is set", testCodeFrom({}), { test: null, problem: "" });
check("an end date is required", testCodeFrom({ AUTH_TEST_CODES: "WP-7K3M-Q9XA" }).test, null);
check("a bad end date turns it off", testCodeFrom({ AUTH_TEST_CODES: "WP-7K3M-Q9XA", AUTH_TEST_CODE_UNTIL: "soon" }).test, null);
check("a short code turns it off", testCodeFrom({ AUTH_TEST_CODES: "WP-7K3M-Q9XA,ABC", AUTH_TEST_CODE_UNTIL: UNTIL }).test, null);
check("not both kinds", testCodeFrom({ AUTH_TEST_CODE: "weprepare_testing_dec21", AUTH_TEST_CODES: "WP-7K3M-Q9XA", AUTH_TEST_CODE_UNTIL: UNTIL }).test, null);
check("no code twice", testCodeFrom({ AUTH_TEST_CODES: "WP-7K3M-Q9XA,wp 7k3m q9xa", AUTH_TEST_CODE_UNTIL: UNTIL }).test, null);
const invite = testCodeFrom({ AUTH_TEST_CODES: " WP-7K3M-Q9XA , WP-4HT2-ZN8C ", AUTH_TEST_CODE_UNTIL: UNTIL }).test!;
check("invite codes, read plainly", [invite.kind, invite.codes], ["invite", ["WP7K3MQ9XA", "WP4HT2ZN8C"]]);
const shared = testCodeFrom({ AUTH_TEST_CODE: "weprepare_testing_dec21", AUTH_TEST_CODE_UNTIL: UNTIL }).test!;
check("one shared code", [shared.kind, shared.codes], ["shared", ["WEPREPARE_TESTING_DEC21"]]);

const before = Date.parse(UNTIL) - 1000;
check("typed any case, with spaces or dashes", matchTestCode(invite, "wp 4ht2-zn8c", before), "WP4HT2ZN8C");
check("a wrong code matches nothing", matchTestCode(invite, "WP-4HT2-ZN8D", before), null);
check("nothing after the end date", matchTestCode(invite, "WP-4HT2-ZN8C", Date.parse(UNTIL)), null);

/* ── through the door ──────────────────────────────────────────────────── */

const dir = mkdtempSync(join(tmpdir(), "shell-testcode-"));
const ownersFile = join(dir, ".run", "test_code_owners.json");
let clock = before;
const sent: string[] = [];
let lastCode = "";

async function door(testCode: TestCode | null, file?: string): Promise<{ url: string; server: Server }> {
  const routes = signInRoutes({
    mode: "email",
    secret: "s".repeat(40),
    staff: "ansh@gmail.com:admin",
    domains: "gmail.com",
    deliver: (email, code) => {
      sent.push(email);
      lastCode = code;
    },
    secureCookie: false,
    testCode,
    testOwnersFile: file,
    now: () => clock,
  });
  const server = createServer((req, res) => void routes(req, res));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

const post = async (url: string, path: string, body: unknown) => {
  const r = await fetch(url + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, json: (await r.json()) as Record<string, any>, cookie: r.headers.get("set-cookie") ?? "" };
};
const me = async (url: string) => (await (await fetch(url + "/auth/me")).json()) as Record<string, unknown>;

const a = await door(invite, ownersFile);
check("the page is told a test is on, never the code", await me(a.url), { mode: "email", session: null, testing: true });

const riya = await post(a.url, "/auth/verify", { email: "Riya@Gmail.com ", code: "wp-7k3m-q9xa" });
check("an invite code signs a student in", [riya.status, riya.json.session?.role, riya.json.session?.email], [200, "student", "riya@gmail.com"]);
check("with a session cookie", riya.cookie.startsWith("ai_session="), true);
check("no email was needed", sent, []);
check("again, the same person", (await post(a.url, "/auth/verify", { email: "riya@gmail.com", code: "WP7K3MQ9XA" })).status, 200);
const taken = await post(a.url, "/auth/verify", { email: "arjun@gmail.com", code: "WP-7K3M-Q9XA" });
check("someone else's code is refused", [taken.status, taken.json.detail], [403, "This invite code already belongs to another email. Ask the WePrepare team for your own."]);
check("the owners file holds emails, not codes", readFileSync(ownersFile, "utf8").includes("7K3M"), false);
check("another code is still free", (await post(a.url, "/auth/verify", { email: "arjun@gmail.com", code: "WP-4HT2-ZN8C" })).status, 200);

const staff = await post(a.url, "/auth/verify", { email: "ansh@gmail.com", code: "WP-4HT2-ZN8C" });
check("never staff", [staff.status, staff.json.detail], [403, "Staff sign in with the code sent to their email, not an invite code."]);
const outsider = await post(a.url, "/auth/verify", { email: "kavya@college.edu", code: "WP-4HT2-ZN8C" });
check("only allowed domains", [outsider.status, outsider.json.detail], [403, "Use an email address ending in @gmail.com to sign in."]);
check("an email is required", (await post(a.url, "/auth/verify", { email: "nobody", code: "WP-4HT2-ZN8C" })).status, 422);
const wrong = await post(a.url, "/auth/verify", { email: "kabir@gmail.com", code: "WP-0000-0000" });
check("a wrong testing code says so", [wrong.status, wrong.json.detail], [401, "That invite code isn't right. Check it with the WePrepare team and try again."]);
const sixDigits = await post(a.url, "/auth/verify", { email: "kabir@gmail.com", code: "123456" });
check("six digits take the ordinary emailed-code path", [sixDigits.status, String(sixDigits.json.detail).includes("invite code")], [401, false]);
a.server.close();

// A restart: the owners come back from the file, so a used code stays used.
const b = await door(invite, ownersFile);
check("after a restart the code is still Riya's", (await post(b.url, "/auth/verify", { email: "arjun@gmail.com", code: "WP-7K3M-Q9XA" })).status, 403);
clock = Date.parse(UNTIL);
check("after the end date the page is not told", await me(b.url), { mode: "email", session: null });
check("and the code no longer works", (await post(b.url, "/auth/verify", { email: "riya@gmail.com", code: "WP-7K3M-Q9XA" })).status, 401);
b.server.close();

// One email, one code: a second code must not open an account somebody already has.
clock = before;
const oneFile = join(dir, ".run", "one_code_each.json");
const e = await door(invite, oneFile);
await post(e.url, "/auth/verify", { email: "riya@gmail.com", code: "WP-7K3M-Q9XA" });
const second = await post(e.url, "/auth/verify", { email: " RIYA@gmail.com", code: "WP-4HT2-ZN8C" });
check("another code cannot open an email that has one", [second.status, second.json.detail, second.cookie], [403, "This email already uses a different invite code. Enter that one, or ask the WePrepare team.", ""]);
check("and the refused code is still free", (await post(e.url, "/auth/verify", { email: "arjun@gmail.com", code: "WP-4HT2-ZN8C" })).status, 200);
e.server.close();

// An email that signed in with a code sent to it is somebody's account: an unused invite code must not open it.
const provenFile = join(dir, ".run", "proven.json");
const g = await door(invite, provenFile);
await post(g.url, "/auth/code", { email: "kabir@gmail.com" });
check("an emailed code signs in while invite codes work", (await post(g.url, "/auth/verify", { email: "kabir@gmail.com", code: lastCode })).status, 200);
g.server.close();
const h = await door(invite, provenFile);
const spare = await post(h.url, "/auth/verify", { email: "Kabir@gmail.com", code: "WP-7K3M-Q9XA" });
check("an unused invite code cannot open that email, after a restart too", [spare.status, spare.json.detail, spare.cookie], [403, "This email has its own code, shown in Settings under Account. Enter that one, or leave this empty and we'll email you a code.", ""]);
check("and the invite code is still free", (await post(h.url, "/auth/verify", { email: "riya@gmail.com", code: "WP-7K3M-Q9XA" })).status, 200);
h.server.close();

// Signing in with an emailed code gives that email a code of its own, for next time.
const ownFile = join(dir, ".run", "own_code.json");
const signedIn = async (url: string, cookie: string) =>
  (await (await fetch(url + "/auth/me", { headers: { Cookie: cookie.split(";")[0]! } })).json()) as Record<string, any>;
const o = await door(invite, ownFile);
const byEmail = async (email: string) => {
  await post(o.url, "/auth/code", { email });
  return post(o.url, "/auth/verify", { email, code: lastCode });
};
const meera = await byEmail("Meera@gmail.com");
const own = String(meera.json.code);
check("an emailed sign-in is given a code", [meera.status, /^WP-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(own)], [200, true]);
check("Settings can show it", (await signedIn(o.url, meera.cookie)).code, own);
const arun = await byEmail("arun@gmail.com");
check("somebody else's is different", arun.json.code === own, false);
o.server.close();
const o2 = await door(invite, ownFile);
const back = await post(o2.url, "/auth/verify", { email: "meera@gmail.com", code: own.toLowerCase() });
check("it signs the same student in, after a restart too", [back.status, back.json.session], [200, meera.json.session]);
check("it opens no other account", [
  (await post(o2.url, "/auth/verify", { email: "arun@gmail.com", code: own })).status,
  (await post(o2.url, "/auth/verify", { email: "newcomer@gmail.com", code: own })).status,
], [401, 401]);
await post(o2.url, "/auth/code", { email: "meera@gmail.com" });
const later = await post(o2.url, "/auth/verify", { email: "meera@gmail.com", code: lastCode });
check("shown once at sign-in, not every time", [later.status, "code" in later.json], [200, false]);

// Somebody with an invite code keeps it, however they sign in.
const priya = await post(o2.url, "/auth/verify", { email: "priya@gmail.com", code: "WP-7K3M-Q9XA" });
await post(o2.url, "/auth/code", { email: "priya@gmail.com" });
check("an invited student keeps the code they came with", [
  (await signedIn(o2.url, priya.cookie)).code,
  (await post(o2.url, "/auth/verify", { email: "priya@gmail.com", code: lastCode })).json.code,
], ["WP-7K3M-Q9XA", "WP-7K3M-Q9XA"]);

// Never staff, and nothing once the test is over.
await post(o2.url, "/auth/code", { email: "ansh@gmail.com" });
const boss = await post(o2.url, "/auth/verify", { email: "ansh@gmail.com", code: lastCode });
check("staff get none", [boss.json.session.role, boss.json.code, (await signedIn(o2.url, boss.cookie)).code], ["admin", undefined, undefined]);
clock = Date.parse(UNTIL);
check("after the end date it signs nobody in", (await post(o2.url, "/auth/verify", { email: "meera@gmail.com", code: own })).status, 401);
check("and Settings shows none", "code" in (await signedIn(o2.url, meera.cookie)), false);
clock = before;
o2.server.close();

// The team withdraws a lost code and hands out another: the email is free to take it.
const reissued = testCodeFrom({ AUTH_TEST_CODES: "WP-4HT2-ZN8C,WP-9QQW-RT5M", AUTH_TEST_CODE_UNTIL: UNTIL }).test!;
const f = await door(reissued, oneFile);
check("a withdrawn code no longer holds its email", (await post(f.url, "/auth/verify", { email: "riya@gmail.com", code: "WP-9QQW-RT5M" })).status, 200);
f.server.close();

const c = await door(shared);
check("a shared code signs in any allowed email", [
  (await post(c.url, "/auth/verify", { email: "riya@gmail.com", code: "weprepare_testing_dec21" })).status,
  (await post(c.url, "/auth/verify", { email: "arjun@gmail.com", code: "WEPREPARE_TESTING_DEC21" })).status,
], [200, 200]);
c.server.close();

const d = await door(null);
check("no testing code: nothing changes", [await me(d.url), (await post(d.url, "/auth/verify", { email: "riya@gmail.com", code: "WP-7K3M-Q9XA" })).status], [{ mode: "email", session: null }, 401]);
d.server.close();

// Wrong codes are counted: five for one email, and typed codes wait a quarter of an hour for it.
const limitFile = join(dir, ".run", "limits.json");
const l = await door(invite, limitFile);
const guess = (email: string, code: string) => post(l.url, "/auth/verify", { email, code });
for (let i = 0; i < 5; i++) await guess("riya@gmail.com", "WP-0000-000" + i);
const locked = await guess(" Riya@Gmail.com", "WP-7K3M-Q9XA");
check("after five wrong codes even the right one waits", [locked.status, locked.json.detail, locked.cookie], [429, "Too many wrong codes. Wait 15 minutes, or leave this empty and we'll email you a code.", ""]);
check("another email is not held up", (await guess("arjun@gmail.com", "WP-4HT2-ZN8C")).status, 200);
await post(l.url, "/auth/code", { email: "riya@gmail.com" });
check("an emailed code still gets them in", (await guess("riya@gmail.com", lastCode)).status, 200);
clock = before + 15 * 60_000;
const longer = testCodeFrom({ AUTH_TEST_CODES: "WP-7K3M-Q9XA,WP-4HT2-ZN8C,WP-9QQW-RT5M", AUTH_TEST_CODE_UNTIL: "2027-02-01T00:00:00+05:30" }).test!;
l.server.close();
clock = before - 60 * 60_000;
const m = await door(longer, join(dir, ".run", "limits2.json"));
const tryCode = (email: string, code: string) => post(m.url, "/auth/verify", { email, code });
for (let i = 0; i < 5; i++) await tryCode("riya@gmail.com", "WP-0000-000" + i);
clock += 15 * 60_000;
check("fifteen minutes later the right code works", (await tryCode("riya@gmail.com", "WP-7K3M-Q9XA")).status, 200);
for (let i = 0; i < 100; i++) await tryCode(`guess${i}@gmail.com`, "WP-0000-0000");
check("a hundred wrong codes across emails stop typed codes for everyone", (await tryCode("arjun@gmail.com", "WP-4HT2-ZN8C")).status, 429);
m.server.close();
clock = before;

// A student whose code got out replaces it.
const renewFile = join(dir, ".run", "renew.json");
const n = await door(invite, renewFile);
await post(n.url, "/auth/code", { email: "meera@gmail.com" });
const first = await post(n.url, "/auth/verify", { email: "meera@gmail.com", code: lastCode });
const renew = async (url: string, cookie: string) => {
  const r = await fetch(url + "/auth/code/new", { method: "POST", headers: { Cookie: cookie.split(";")[0]! } });
  return { status: r.status, json: (await r.json()) as Record<string, any> };
};
check("Settings is told the code can be replaced", (await signedIn(n.url, first.cookie)).codeReplaceable, true);
const fresh = await renew(n.url, first.cookie);
check("a new code is handed out", [fresh.status, fresh.json.code !== first.json.code, /^WP-/.test(fresh.json.code)], [200, true, true]);
n.server.close();
const n2 = await door(invite, renewFile);
check("after a restart the old code is dead and the new one works", [
  (await post(n2.url, "/auth/verify", { email: "meera@gmail.com", code: first.json.code })).status,
  (await post(n2.url, "/auth/verify", { email: "meera@gmail.com", code: fresh.json.code })).status,
], [401, 200]);
check("nobody signed out can replace a code", (await renew(n2.url, "")).status, 401);
const holder = await post(n2.url, "/auth/verify", { email: "priya@gmail.com", code: "WP-7K3M-Q9XA" });
check("an invite code is not replaced this way", [(await renew(n2.url, holder.cookie)).status, "codeReplaceable" in (await signedIn(n2.url, holder.cookie))], [403, false]);
n2.server.close();

// Reminders need an address: whoever is signed in by email is on the list.
const seenFile = join(dir, ".run", "seen.json");
const q = await door(shared, seenFile);
await post(q.url, "/auth/verify", { email: "tara@gmail.com", code: "weprepare_testing_dec21" });
check("a shared-code sign-in is on the list", new TestCodeOwners(seenFile).emailOf(subjectForEmail("tara@gmail.com")), "tara@gmail.com");
const older = `ai_session=${sign(identityOf("dev@gmail.com", new Map(), clock), "s".repeat(40))}`;
await signedIn(q.url, older);
check("so is a session from before the list", new TestCodeOwners(seenFile).emailOf(subjectForEmail("dev@gmail.com")), "dev@gmail.com");
q.server.close();

rmSync(dir, { recursive: true, force: true });
