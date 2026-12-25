/**
 * Reminders before an unused resume is deleted (25 Dec 2026): every week in the last month, every
 * day in the last week. M01 keeps the dates and does the deleting (its `unused.py`), but has no
 * emails; this server has the emails of the people who signed in. So through the day it asks M01
 * what is due, sends it, and tells M01 which reminders went out. Only those move a resume towards
 * deletion: mail that fails, or a student whose address we don't have, keeps the resume.
 *
 * Guests are the exception. Their id is random and no sign-in leads back to it, so there is nobody
 * to remind and nobody who could still open the resume: it is counted down without an email.
 */
import { TestCodeOwners, signIdentity } from "./auth.ts";
import type { Mailer } from "./mail.ts";

export interface ReminderOptions {
  /** M01's port on this machine. */
  port: number;
  /** Signs the identity M01 checks, as every proxied request does. */
  idSecret: string;
  /** Who signed in with which email (auth.ts, `TestCodeOwners`). */
  ownersFile: string;
  /** Null when no mail is configured: then nobody is reminded, and nothing is counted down. */
  send: Mailer | null;
  /** The app's address, for the link. */
  site: string;
  log?: (line: string) => void;
}

interface Due {
  resume_id: string;
  candidate_id: string;
  filename: string | null;
  /** YYYY-MM-DD */
  delete_on: string;
  days_left: number;
}

export interface Round {
  deleted: number;
  failed: number;
  /** Resumes whose student was reminded in this round. */
  reminded: number;
  /** Due, but the email did not go, or we have no address. Asked again next time. */
  waiting: number;
}

/** A guest's id is `randomUUID()` (version 4). An id made from an email is version 8 (`subjectForEmail`). */
const isGuest = (subject: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4/i.test(subject);

const longDate = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const inDays = (left: number) => (left <= 1 ? "tomorrow" : `in ${left} days`);

/** One email for one student, whatever number of their resumes are due today. */
export function reminderEmail(due: readonly Due[], site: string): { subject: string; text: string } {
  const [first] = [...due].sort((a, b) => a.days_left - b.days_left);
  const one = due.length === 1;
  const names = due.map((d) => `  - ${(d.filename ?? "Pasted text").replace(/[\x00-\x1f\x7f]+/g, " ")}, on ${longDate(d.delete_on)} (${inDays(d.days_left)})`);
  return {
    subject: one
      ? `Your resume on WePrepare will be deleted ${inDays(first!.days_left)}`
      : `${due.length} of your resumes on WePrepare will be deleted soon`,
    text: [
      "Hello,",
      `We delete a resume after 12 months without use. ${one ? "This one is" : "These are"} due:`,
      names.join("\n"),
      `To keep ${one ? "it" : "one"}, sign in with this email and open it from your list of resumes:\n${site.replace(/\/+$/, "")}/resume\nIt then stays for another 12 months.`,
      `If you don't need ${one ? "it" : "them"}, there is nothing to do. The projects and skills we read from ${one ? "it" : "them"} stay in your library.`,
      "We send this every week in the last month, and every day in the last week.",
      "WePrepare",
    ].join("\n\n"),
  };
}

export class ResumeReminders {
  private readonly options: ReminderOptions;
  /** Sent, but M01 has not taken it down yet: said to M01 again, never to the student. */
  private readonly unconfirmed = new Set<string>();

  constructor(options: ReminderOptions) {
    this.options = options;
  }

  private async ask(path: string): Promise<Response> {
    const { port, idSecret } = this.options;
    const who = { role: "admin", subject: "admin:shell", email: "", exp: 0 } as const;
    const answer = await fetch(`http://127.0.0.1:${port}/v1/resumes/unused/${path}`, {
      method: "POST",
      headers: { "X-Role": who.role, "X-Candidate-Id": who.subject, "X-Identity": signIdentity(who, idSecret) },
      signal: AbortSignal.timeout(60_000),
    });
    if (!answer.ok) throw new Error(`resume-ingestion answered ${answer.status}`);
    return answer;
  }

  private async confirm(due: Due): Promise<void> {
    const key = `${due.resume_id} ${due.delete_on} ${due.days_left}`;
    this.unconfirmed.add(key);
    await this.ask(`${due.resume_id}/reminded`);
    this.unconfirmed.delete(key);
  }

  /** Ask, send, confirm. Safe to repeat: M01 names a reminder once a day at most. */
  async round(): Promise<Round> {
    const { send, site, ownersFile } = this.options;
    const found = (await (await this.ask("sweep")).json()) as { deleted: number; failed: number; reminders: Due[] };
    const out: Round = { deleted: found.deleted, failed: found.failed, reminded: 0, waiting: 0 };
    const owners = new TestCodeOwners(ownersFile);
    const students = new Map<string, Due[]>();
    for (const due of found.reminders) {
      if (this.unconfirmed.has(`${due.resume_id} ${due.delete_on} ${due.days_left}`) || isGuest(due.candidate_id)) {
        await this.confirm(due).catch(() => undefined);
        continue;
      }
      students.set(due.candidate_id, [...(students.get(due.candidate_id) ?? []), due]);
    }
    for (const [subject, due] of students) {
      const email = send && owners.emailOf(subject);
      const message = reminderEmail(due, site);
      if (!send || !email || !(await send(email, message.subject, message.text))) {
        out.waiting += due.length;
        continue;
      }
      out.reminded += due.length;
      for (const one of due) await this.confirm(one).catch(() => undefined);
    }
    return out;
  }
}

/** Two minutes after the server starts, then every hour while it runs. It is on for part of the day only,
 *  so there is no fixed time of day to wait for. */
export function keepReminding(options: ReminderOptions): void {
  const log = options.log ?? ((line: string) => console.warn(`[shell] unused resumes: ${line}`));
  const reminders = new ResumeReminders(options);
  let busy = false;
  const go = async () => {
    if (busy) return;
    busy = true;
    try {
      const { deleted, failed, reminded, waiting } = await reminders.round();
      // Counts only: the log never says whose.
      if (deleted || failed || reminded || waiting) {
        log(`${deleted} deleted, ${reminded} reminded, ${waiting} not reached and kept, ${failed} could not be deleted`);
      }
    } catch (error) {
      log(`not checked (${(error as Error).message}); trying again within the hour`);
    } finally {
      busy = false;
    }
  };
  setTimeout(() => void go(), 2 * 60_000).unref();
  setInterval(() => void go(), 60 * 60_000).unref();
}
