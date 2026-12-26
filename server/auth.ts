/**
 * Sign-in that proves who is signing in (good_and_bads #14, 2026-11-22).
 *
 * Until now the shell's sign-in was a college email with nothing behind it: the
 * browser sent `X-Role` and `X-Candidate-Id`, and every module believed them, so
 * typing another student's email showed their interviews, answers and skill
 * graph. Every backend listens on 127.0.0.1; the shell's proxy is the one door a
 * student's browser comes through. So the door checks, and nothing behind it
 * has to change:
 *
 *   POST /auth/code    {email}        a six-digit code to that address
 *   POST /auth/verify  {email, code}  a signed, HttpOnly session cookie
 *   GET  /auth/me                      who the cookie says, and the mode
 *   POST /auth/signout                 the cookie cleared
 *
 * and, on every proxied request, `identityFor()` is the ONLY source of the
 * identity headers: whatever the browser sent is removed, and the cookie's
 * identity (or none) is put in its place.
 *
 * `AUTH_MODE=email` turns it on. The default is `demo` — the open sign-in, the
 * demo student and the staff role buttons, as before — so a laptop demo and
 * every module's own tests are unchanged. Staff roles come only from
 * `AUTH_STAFF` ("email:role,email:role"); anyone else proving an email is a
 * student. The code goes through `deliver`: the console and a file until a
 * mail transport is configured — a real pilot needs one (see the README).
 *
 * Node only (node:crypto, node:fs): vite.config.ts and the production server
 * (./prod.ts) import it, and the tests run it directly.
 */
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { dirname } from "node:path";

export type AuthMode = "demo" | "email";
export type Role = "student" | "placement_officer" | "reviewer" | "admin";

export interface Identity {
  role: Role;
  subject: string;
  email: string;
  /** Seconds since the epoch. */
  exp: number;
}

export const COOKIE = "ai_session";
export const CODE_TTL_MS = 10 * 60_000;
export const CODE_TRIES = 5;
export const RESEND_AFTER_MS = 30_000;
export const SESSION_TTL_S = 12 * 3600;
/** Headers only the door may set. A browser that sends them is ignored. */
export const IDENTITY_HEADERS = ["x-role", "x-candidate-id", "x-service-secret", "x-identity", "x-candidate-scope"] as const;

const ROLES: readonly Role[] = ["student", "placement_officer", "reviewer", "admin"];

export function authMode(env: Record<string, string | undefined> = process.env): AuthMode {
  return (env.AUTH_MODE ?? "").trim().toLowerCase() === "email" ? "email" : "demo";
}

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normaliseEmail(email));
}

/** The same id the browser derives (src/lib/account.ts): SHA-256, first 16
 *  bytes, RFC 9562 version 8 and variant bits. */
export function subjectForEmail(email: string): string {
  const bytes = createHash("sha256").update(`ai-interviewer:student:${normaliseEmail(email)}`).digest().subarray(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x80;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** `AUTH_STAFF` as {email: role}. A malformed entry or an unknown role is skipped. */
export function staffList(raw: string | undefined): Map<string, Role> {
  const out = new Map<string, Role>();
  for (const pair of (raw ?? "").split(",")) {
    const [email, role] = pair.split(":").map((s) => s?.trim() ?? "");
    if (email && role && ROLES.includes(role as Role) && role !== "student" && looksLikeEmail(email)) {
      out.set(normaliseEmail(email), role as Role);
    }
  }
  return out;
}

/** `AUTH_DOMAINS`: who may ask for a code. `null` when nothing was set. */
export type Domains = "*" | ReadonlySet<string> | null;

/** A badly typed entry throws: skipping it would quietly lock people out. */
export function domainList(raw: string | undefined): Domains {
  const entries = (raw ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
  if (entries.includes("*")) return "*";
  for (const entry of entries) {
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(entry)) throw new Error(`AUTH_DOMAINS: "${entry}" is not a domain`);
  }
  return entries.length ? new Set(entries) : null;
}

/** Staff named in `AUTH_STAFF` always may; anyone else needs a listed domain, matched whole. */
export function mayAskForCode(email: string, domains: Domains, staff: Map<string, Role>): boolean {
  const clean = normaliseEmail(email);
  if (domains === null || domains === "*" || staff.has(clean)) return true;
  return domains.has(clean.slice(clean.lastIndexOf("@") + 1));
}

/* ── testing codes (21 Dec 2026, the 10-junior test) ───────────────────────
 * Codes cannot be emailed to everyone yet (SES is in its sandbox; Gmail needs
 * a phone), so a closed test may set testing codes instead:
 *
 *   AUTH_TEST_CODES=CODE1,CODE2,...   invite codes, one per tester
 *   AUTH_TEST_CODE=<one code>         or one code shared by every tester
 *   AUTH_TEST_CODE_UNTIL=<ISO date-time, e.g. 2027-01-01T00:00:00+05:30>
 *
 * Wrong codes are counted (`WrongCodes`): five for one email, or a hundred in all,
 * stop typed codes for a quarter of an hour; emailed codes still work. A student can
 * replace their own code; the team withdraws invite codes by removing them here.
 *
 * An invite code belongs to the first email that signs in with it, and to no
 * other after that; an email with a code takes no second one. An email that
 * signs in with an emailed code is given a code of its own (`personalCode`), so
 * a spare invite code cannot open somebody's account (`TestCodeOwners` keeps
 * who, in a file). A shared code signs
 * in as any email typed, so one tester can sign in as another. Either way it is
 * fenced: never staff (they still prove their email), only an email that
 * AUTH_DOMAINS allows, and only until UNTIL. A code with no end date, a bad
 * date, a short code or both kinds at once turns it off.
 */
export type TestCodeKind = "shared" | "invite";

export interface TestCode {
  kind: TestCodeKind;
  /** As compared: `plainCode` of each. */
  codes: string[];
  /** Milliseconds since the epoch: the codes work before this moment only. */
  until: number;
}

export const TEST_CODE_MIN = 8;

/** Read without case, spaces or dashes: "wp-7k3m q9xa" is "WP7K3MQ9XA". */
export function plainCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, "");
}

export function testCodeFrom(env: Record<string, string | undefined>): { test: TestCode | null; problem: string } {
  const shared = env.AUTH_TEST_CODE?.trim() ?? "";
  const invites = (env.AUTH_TEST_CODES ?? "").split(",").map((c) => c.trim()).filter(Boolean);
  const rawUntil = env.AUTH_TEST_CODE_UNTIL?.trim() ?? "";
  if (!shared && !invites.length && !rawUntil) return { test: null, problem: "" };
  if (shared && invites.length) return { test: null, problem: "set AUTH_TEST_CODE or AUTH_TEST_CODES, not both" };
  const codes = (shared ? [shared] : invites).map(plainCode);
  if (!codes.length) return { test: null, problem: "AUTH_TEST_CODE_UNTIL is set, but no AUTH_TEST_CODES or AUTH_TEST_CODE" };
  if (codes.some((c) => c.length < TEST_CODE_MIN)) {
    return { test: null, problem: `every testing code needs at least ${TEST_CODE_MIN} letters or digits` };
  }
  if (new Set(codes).size !== codes.length) return { test: null, problem: "AUTH_TEST_CODES names the same code twice" };
  const until = Date.parse(rawUntil);
  if (!rawUntil || Number.isNaN(until)) {
    return { test: null, problem: "AUTH_TEST_CODE_UNTIL must be a date-time such as 2027-01-01T00:00:00+05:30" };
  }
  return { test: { kind: shared ? "shared" : "invite", codes, until }, problem: "" };
}

export function testCodeActive(test: TestCode | null | undefined, now = Date.now()): test is TestCode {
  return !!test && now < test.until;
}

/** The testing code typed, as kept, or null. Every code is compared, as hashes
 *  and in constant time, so the time taken says nothing about any of them. */
export function matchTestCode(test: TestCode | null | undefined, given: string, now = Date.now()): string | null {
  if (!testCodeActive(test, now)) return null;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  const typed = digest(plainCode(given));
  let found: string | null = null;
  for (const code of test.codes) if (timingSafeEqual(typed, digest(code))) found = code;
  return found;
}

/** The code an email gets once it has signed in with a code sent to it, for signing in
 *  without waiting for an email. Worked out from the session secret rather than kept, so
 *  no file holds it, and a new AUTH_SECRET gives everyone a new one. It opens this email only. */
export function personalCode(email: string, secret: string, renewed = 0): string {
  // No 0, 1, I or O: these are read off a screen and typed on another one.
  const letters = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = createHmac("sha256", secret).update(`personal-code-v1:${normaliseEmail(email)}${renewed ? `:${renewed}` : ""}`).digest();
  return `WP${Array.from(bytes.subarray(0, 8), (byte) => letters[byte % 32]).join("")}`;
}

/** As people are shown it: "WP7K3MQ9XA" is "WP-7K3M-Q9XA". A code of another shape stays as it is. */
export function shownCode(code: string): string {
  return code.replace(/^WP(.{4})(.{4})$/, "WP-$1-$2");
}

/** Is `given` this email's own code? In constant time, as the invite codes are compared. */
export function isPersonalCode(email: string, given: string, secret: string, renewed = 0): boolean {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(plainCode(given)), digest(personalCode(email, secret, renewed)));
}

/** Which email each invite code belongs to: the first one to sign in with it. And which
 *  emails signed in with a code sent to them. Kept in a small JSON file, keyed by the code's hash (the file holds no code),
 *  so a restart frees nothing. Without a file it lasts until the restart. */
export class TestCodeOwners {
  private readonly owners: Record<string, string> = {};
  private readonly file: string | null;

  constructor(file: string | null = null) {
    this.file = file;
    if (!file) return;
    try {
      Object.assign(this.owners, JSON.parse(readFileSync(file, "utf8")) as Record<string, string>);
    } catch {
      // No file yet: no code has been used.
    }
  }

  /** May `email` use `code`? Yes when the code is theirs already, or when it is
   *  nobody's and they hold none of the other codes in `inUse` (a code the team
   *  has withdrawn no longer holds its email). */
  claim(code: string, email: string, inUse: readonly string[]): "ok" | "code-taken" | "email-taken" | "email-proven" {
    const keyOf = TestCodeOwners.keyOf;
    const key = keyOf(code);
    const clean = normaliseEmail(email);
    const owner = this.owners[key];
    if (owner) return owner === clean ? "ok" : "code-taken";
    if (inUse.some((other) => this.owners[keyOf(other)] === clean)) return "email-taken";
    if (this.owners[TestCodeOwners.provenKey(clean)]) return "email-proven";
    this.owners[key] = clean;
    this.save();
    return "ok";
  }

  /** This email signed in with a code sent to it: from now on no unused invite code opens
   *  it, and its own code does. True the first time. */
  prove(email: string): boolean {
    if (this.proven(email)) return false;
    const clean = normaliseEmail(email);
    this.owners[TestCodeOwners.provenKey(clean)] = clean;
    this.save();
    return true;
  }

  proven(email: string): boolean {
    return !!this.owners[TestCodeOwners.provenKey(normaliseEmail(email))];
  }

  /** Somebody is signed in with this email: keep the address, for the reminders before an
   *  unused resume is deleted. It claims no code and proves nothing. */
  seen(email: string): void {
    const clean = normaliseEmail(email);
    const key = `seen:${TestCodeOwners.keyOf(clean)}`;
    if (this.owners[key]) return;
    this.owners[key] = clean;
    this.save();
  }

  /** How many times this email has replaced its own code. */
  renewals(email: string): number {
    return Number(this.owners[TestCodeOwners.renewedKey(email)] ?? 0);
  }

  /** Replace this email's own code: the one before it stops working. */
  renew(email: string): void {
    this.owners[TestCodeOwners.renewedKey(email)] = String(this.renewals(email) + 1);
    this.save();
  }

  private static renewedKey(email: string): string {
    return `renewed:${TestCodeOwners.keyOf(normaliseEmail(email))}`;
  }

  /** Which of the codes in `inUse` this email signed in with, if any. */
  inviteOf(email: string, inUse: readonly string[]): string | null {
    const clean = normaliseEmail(email);
    return inUse.find((code) => this.owners[TestCodeOwners.keyOf(code)] === clean) ?? null;
  }

  /** Everyone who has signed in, once each. */
  emails(): string[] {
    return [...new Set(Object.values(this.owners).filter((value) => value.includes("@")))].sort();
  }

  /** The address of the student with this id, if they have signed in with it. */
  emailOf(subject: string): string | null {
    return Object.values(this.owners).find((email) => subjectForEmail(email) === subject) ?? null;
  }

  private static keyOf(code: string): string {
    return createHash("sha256").update(code).digest("hex");
  }

  /** Beside the codes in the same file. A code's key is only hex, so the two never meet. */
  private static provenKey(clean: string): string {
    return `emailed:${TestCodeOwners.keyOf(clean)}`;
  }

  private save(): void {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.owners, null, 1));
    renameSync(`${this.file}.tmp`, this.file);
  }
}

export function identityOf(email: string, staff: Map<string, Role>, now = Date.now()): Identity {
  const clean = normaliseEmail(email);
  const role = staff.get(clean) ?? "student";
  return {
    role,
    subject: role === "student" ? subjectForEmail(clean) : `${role}:${clean}`,
    email: clean,
    exp: Math.floor(now / 1000) + SESSION_TTL_S,
  };
}

/** "Explore as guest" (AUTH_GUEST=1): a new student nobody has been before, with no
 *  email or code. Always a student, and a random id, so no guest can reach another
 *  person's record. */
export function guestIdentity(now = Date.now()): Identity {
  return { role: "student", subject: randomUUID(), email: "", exp: Math.floor(now / 1000) + SESSION_TTL_S };
}

/* ── the session token: base64url(payload).base64url(hmac) ─────────────── */

const b64 = (buf: Buffer) => buf.toString("base64url");

export function sign(identity: Identity, secret: string): string {
  const body = b64(Buffer.from(JSON.stringify(identity)));
  return `${body}.${b64(createHmac("sha256", secret).update(body).digest())}`;
}

export function verify(token: string | undefined, secret: string, now = Date.now()): Identity | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const want = createHmac("sha256", secret).update(body).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const identity = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Identity;
    if (!ROLES.includes(identity.role) || !identity.subject || identity.exp * 1000 < now) return null;
    return identity;
  } catch {
    return null;
  }
}

export function cookieValue(header: string | undefined, name = COOKIE): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

/* ── wrong testing codes ───────────────────────────────────────────────── */

const WRONG_WINDOW_MS = 15 * 60_000;
const WRONG_PER_EMAIL = 5;
/** Across all emails, since a guesser can type a new one each time. */
const WRONG_IN_ALL = 100;

/** Wrong invite, shared and personal codes in the last quarter of an hour. Emailed codes
 *  count their own tries (`CodeBook`). Kept in memory: a restart forgets them. */
export class WrongCodes {
  private recent: { email: string; at: number }[] = [];

  blocked(email: string, now: number): boolean {
    this.recent = this.recent.filter((wrong) => now - wrong.at < WRONG_WINDOW_MS);
    const clean = normaliseEmail(email);
    return this.recent.length >= WRONG_IN_ALL || this.recent.filter((wrong) => wrong.email === clean).length >= WRONG_PER_EMAIL;
  }

  note(email: string, now: number): void {
    this.recent.push({ email: normaliseEmail(email), at: now });
  }
}

/* ── the codes ─────────────────────────────────────────────────────────── */

interface Pending {
  hash: string;
  expires: number;
  tries: number;
  sentAt: number;
}

export type CodeResult = { ok: true } | { ok: false; status: number; message: string };

export class CodeBook {
  private pending = new Map<string, Pending>();
  private readonly secret: string;

  constructor(secret: string) {
    this.secret = secret;
  }

  private hash(email: string, code: string): string {
    return createHmac("sha256", this.secret).update(`${normaliseEmail(email)}:${code}`).digest("hex");
  }

  /** A fresh code for this address, or why not. The caller delivers it. */
  /** A86: drop an issued code whose email was never sent, so asking again isn't held to the resend wait. */
  forget(email: string): void {
    this.pending.delete(normaliseEmail(email));
  }

  issue(email: string, now = Date.now()): { code: string } | { ok: false; status: number; message: string } {
    const clean = normaliseEmail(email);
    if (!looksLikeEmail(clean)) return { ok: false, status: 422, message: "That doesn't look like an email address." };
    const was = this.pending.get(clean);
    if (was && now - was.sentAt < RESEND_AFTER_MS) {
      return { ok: false, status: 429, message: "A code was just requested. Wait a moment before asking for another." };
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    this.pending.set(clean, { hash: this.hash(clean, code), expires: now + CODE_TTL_MS, tries: 0, sentAt: now });
    return { code };
  }

  check(email: string, code: string, now = Date.now()): CodeResult {
    const clean = normaliseEmail(email);
    const entry = this.pending.get(clean);
    if (!entry || entry.expires < now) {
      this.pending.delete(clean);
      return { ok: false, status: 401, message: "That code has expired. Ask for a new one." };
    }
    entry.tries += 1;
    if (entry.tries > CODE_TRIES) {
      this.pending.delete(clean);
      return { ok: false, status: 429, message: "Too many wrong codes. Ask for a new one." };
    }
    const want = Buffer.from(entry.hash, "hex");
    const got = Buffer.from(this.hash(clean, (code ?? "").trim()), "hex");
    if (!timingSafeEqual(want, got)) return { ok: false, status: 401, message: "That code isn't right. Check the six digits and try again." };
    this.pending.delete(clean);
    return { ok: true };
  }
}

/* ── the door: identity headers come from the cookie, and only from it ── */

/** What to set on a proxied request: the cookie's identity, or nothing. Every
 *  identity header the browser sent is removed first, by the caller. */
export function identityFor(cookieHeader: string | undefined, secret: string, now = Date.now()): Record<string, string> {
  const who = verify(cookieValue(cookieHeader), secret, now);
  return who ? { "X-Role": who.role, "X-Candidate-Id": who.subject } : {};
}

/* ── delivery ──────────────────────────────────────────────────────────── */

/** Until a mail transport is configured: the server's console and a file the
 *  person running the platform can read. Never the HTTP response. */
export function deliverToOutbox(file: string): (email: string, code: string) => void {
  return (email, code) => {
    const line = `${new Date().toISOString()}  ${normaliseEmail(email)}  sign-in code ${code}\n`;
    try {
      mkdirSync(dirname(file), { recursive: true });
      appendFileSync(file, line, "utf8");
    } catch {
      /* the console still has it */
    }
    console.log(`[auth] sign-in code for ${normaliseEmail(email)}: ${code}`);
  };
}

/** Record successful email delivery without leaving the one-time code in logs. */
export function recordSentToOutbox(file: string, email: string): void {
  try {
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${new Date().toISOString()}  ${normaliseEmail(email)}  sent to ${normaliseEmail(email)}\n`, "utf8");
  } catch (error) {
    console.warn(`[auth] email sent to ${normaliseEmail(email)}, but the outbox could not be updated: ${(error as Error).message}`);
  }
}

/* ── the identity a module can check ──────────────────────────────────── */

/** How long a forwarded identity is good for. One request, with room for a slow one. */
export const IDENTITY_TTL_S = 60;

export interface SignedIdentity {
  role: Role;
  sub: string;
  /** Seconds since the epoch. */
  exp: number;
}

const mac = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64url");

/** `v1.<payload>.<mac>`: who the door says is calling, for a minute. A module that
 *  holds the same secret can check it; nothing else a browser sends can stand in. */
export function signIdentity(who: Identity, secret: string, now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ role: who.role, sub: who.subject, exp: Math.floor(now / 1000) + IDENTITY_TTL_S }),
  ).toString("base64url");
  return `v1.${payload}.${mac(secret, `v1.${payload}`)}`;
}

export function verifyIdentity(header: string | undefined, secret: string, now = Date.now()): SignedIdentity | null {
  const parts = (header ?? "").split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const [, payload, given] = parts as [string, string, string];
  const want = mac(secret, `v1.${payload}`);
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const claim = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SignedIdentity;
    if (!ROLES.includes(claim.role) || !claim.sub || claim.exp * 1000 < now) return null;
    return claim;
  } catch {
    return null;
  }
}

/** The key that signs forwarded identities: IDENTITY_SECRET, or one derived from
 *  the session secret so a deployment with only AUTH_SECRET still works. Backends
 *  that verify need the same value, so a deployment should set IDENTITY_SECRET. */
export function identitySecret(env: Record<string, string | undefined>, sessionSecret: string): string {
  return env.IDENTITY_SECRET?.trim() || createHmac("sha256", sessionSecret).update("identity-v1").digest("hex");
}

export const MIN_SECRET_LENGTH = 32;

/** The signing secret: AUTH_SECRET, or a fresh one each start (sessions then
 *  end when the shell restarts, which is the safe direction). */
export function authSecret(env: Record<string, string | undefined> = process.env): string {
  return env.AUTH_SECRET?.trim() || randomBytes(32).toString("hex");
}
