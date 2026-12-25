/**
 * Reminders before an unused resume is deleted (server/resumeReminders.ts, 25 Dec 2026), against a
 * stand-in for M01 that checks the identity it is sent, as the real one does.
 *
 *   npm test
 */
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { TestCodeOwners, subjectForEmail, verifyIdentity } from "../server/auth.ts";
import { createMailer } from "../server/mail.ts";
import { ResumeReminders, reminderEmail } from "../server/resumeReminders.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const SECRET = "i".repeat(40);
const dir = mkdtempSync(join(tmpdir(), "shell-reminders-"));
const ownersFile = join(dir, "owners.json");
const owners = new TestCodeOwners(ownersFile);
owners.prove("Riya@gmail.com");
owners.claim("WP7K3MQ9XA", "arjun@gmail.com", ["WP7K3MQ9XA"]);

const due = (id: string, subject: string, filename: string | null = "resume.pdf", days_left = 14) => ({
  resume_id: id,
  candidate_id: subject,
  filename,
  delete_on: "2028-01-01",
  days_left,
});
const GUEST = "3f0a5c1e-1b2c-4d3e-8f90-123456789abc";

let reminders = [due("r1", subjectForEmail("riya@gmail.com")), due("r2", subjectForEmail("riya@gmail.com"), null, 3)];
let confirming = true;
const confirmed: string[] = [];
const callers = new Set<string>();
const m01 = createServer((req, res) => {
  const who = verifyIdentity(String(req.headers["x-identity"]), SECRET);
  callers.add(`${req.method} ${who?.role}`);
  const one = /^\/v1\/resumes\/unused\/([^/]+)\/reminded$/.exec(req.url ?? "")?.[1];
  if (one) {
    if (confirming) confirmed.push(one);
    res.statusCode = confirming ? 204 : 500;
    return res.end();
  }
  res.statusCode = req.url === "/v1/resumes/unused/sweep" ? 200 : 404;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ deleted: 0, failed: 0, reminders: reminders.filter((r) => !confirmed.includes(r.resume_id)) }));
});
await new Promise<void>((done) => m01.listen(0, "127.0.0.1", done));
const port = (m01.address() as AddressInfo).port;

const inbox: { to: string; subject: string; text: string }[] = [];
let mailUp = true;
const send = createMailer({
  env: { SMTP_HOST: "smtp.example.test", SMTP_PORT: "587", SMTP_USER: "u", SMTP_PASS: "p", MAIL_FROM: "sender@example.test" },
  transport: {
    sendMail: async (message: any) => {
      if (!mailUp) throw new Error("refused");
      inbox.push(message);
    },
  } as never,
  warn: () => undefined,
})!;
const start = (mail: typeof send | null = send) =>
  new ResumeReminders({ port, idSecret: SECRET, ownersFile, send: mail, site: "https://app.example.test/" });

const a = start();
check("one email for both of a student's resumes", [await a.round(), inbox.length, inbox[0]!.to], [{ deleted: 0, failed: 0, reminded: 2, waiting: 0 }, 1, "riya@gmail.com"]);
check("both confirmed, as an administrator M01 can verify", [confirmed, [...callers]], [["r1", "r2"], ["POST admin"]]);
check("it names each resume, the day and where to go", [
  inbox[0]!.text.includes("  - resume.pdf, on 1 January 2028 (in 14 days)"),
  inbox[0]!.text.includes("  - Pasted text, on 1 January 2028 (in 3 days)"),
  inbox[0]!.text.includes("https://app.example.test/resume\n"),
], [true, true, true]);
check("nothing more the same day", [(await a.round()).reminded, inbox.length], [0, 1]);

reminders = [due("r3", subjectForEmail("arjun@gmail.com"), "cv.pdf", 1)];
mailUp = false;
check("mail that fails is not a reminder", [await a.round(), confirmed.includes("r3")], [{ deleted: 0, failed: 0, reminded: 0, waiting: 1 }, false]);
check("nor is having no mail at all", [(await start(null).round()).waiting, confirmed.includes("r3")], [1, false]);
mailUp = true;
confirming = false;
await a.round();
await a.round();
check("sent once, though M01 did not take it down", inbox.filter((m) => m.to === "arjun@gmail.com").length, 1);
confirming = true;
await a.round();
check("and told again until it does", [confirmed.includes("r3"), inbox.length], [true, 2]);
check("the last day says tomorrow", inbox[1]!.subject, "Your resume on WePrepare will be deleted tomorrow");

reminders = [due("r4", subjectForEmail("nobody-we-know@gmail.com"))];
check("a student whose address we don't have keeps theirs", [(await a.round()).waiting, confirmed.includes("r4")], [1, false]);
reminders = [due("r5", GUEST)];
check("a guest has nobody to remind, and is counted down", [await a.round(), confirmed.includes("r5"), inbox.length], [{ deleted: 0, failed: 0, reminded: 0, waiting: 0 }, true, 2]);

check("a file name cannot add lines to the email", reminderEmail([due("r6", GUEST, "a.pdf\r\n\r\nBuy now")], "https://x.test").text.includes("\n\nBuy now"), false);

m01.close();
let refused = "";
await start().round().catch((e: Error) => (refused = e.name));
check("M01 being off is an error the next hour forgives", refused !== "", true);
rmSync(dir, { recursive: true, force: true });
