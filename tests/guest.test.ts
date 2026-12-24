/**
 * "Explore as guest": with AUTH_GUEST=1 a visitor gets in with no email and no
 * code, as a new student of their own. Real HTTP through the production server.
 *
 *   npm test
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { identityFor } from "../server/auth.ts";
import { createShell } from "../server/prod.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const dist = mkdtempSync(join(tmpdir(), "shell-guest-"));
writeFileSync(join(dist, "index.html"), "<!doctype html><title>x</title>");
const secret = "s".repeat(40);

async function shell(guest: boolean | undefined) {
  const server = createShell({
    dist,
    routes: { api: {}, owner: {}, screenOwner: {} },
    secret,
    staff: "ansh@gmail.com:admin",
    domains: "college.edu",
    deliver: () => {},
    auditToken: undefined,
    guest,
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

async function enter(url: string) {
  const r = await fetch(`${url}/auth/guest`, { method: "POST" });
  const json = (await r.json()) as { detail?: string; session?: { role: string; subject: string; email: string } };
  return { status: r.status, json, cookie: r.headers.get("set-cookie") ?? "" };
}
const me = async (url: string, cookie = "") =>
  (await (await fetch(`${url}/auth/me`, { headers: { Cookie: cookie } })).json()) as Record<string, unknown>;

const on = await shell(true);
check("the page is told guests may look around", await me(on.url), { mode: "email", session: null, guest: true });

const first = await enter(on.url);
const second = await enter(on.url);
check("in with no email or code, as a student", [first.status, first.json.session?.role, first.json.session?.email], [200, "student", ""]);
check("each visitor is someone new", first.json.session?.subject === second.json.session?.subject, false);
check("the cookie is HttpOnly and Secure", [/; HttpOnly/.test(first.cookie), /; Secure/.test(first.cookie)], [true, true]);

const cookie = first.cookie.split(";")[0]!;
check("the proxy sends that student to the modules", identityFor(cookie, secret), {
  "X-Role": "student",
  "X-Candidate-Id": first.json.session?.subject,
});
check("the page finds the session again", ((await me(on.url, cookie)).session as { subject?: string } | null)?.subject, first.json.session?.subject);
check("only by POST", (await fetch(`${on.url}/auth/guest`)).status, 404);
on.server.close();

const off = await shell(undefined);
check("off unless asked for: the page is not told", await me(off.url), { mode: "email", session: null });
const refused = await enter(off.url);
check("off unless asked for: no session", [refused.status, refused.cookie], [404, ""]);
off.server.close();

rmSync(dist, { recursive: true, force: true });
