/**
 * The `/auth/*` routes, shared by the dev server (vite.config.ts) and the
 * production one (server/prod.ts), so sign-in behaves the same in both. The
 * codes and the signed session are in ./auth.ts.
 */
import type { IncomingMessage, ServerResponse } from "node:http";

import {
  COOKIE,
  CodeBook,
  SESSION_TTL_S,
  cookieValue,
  domainList,
  guestIdentity,
  identityOf,
  looksLikeEmail,
  mayAskForCode,
  normaliseEmail,
  sign,
  staffList,
  TestCodeOwners,
  isPersonalCode,
  matchTestCode,
  personalCode,
  shownCode,
  testCodeActive,
  verify,
  type AuthMode,
  type TestCode,
} from "./auth.ts";

export interface DoorOptions {
  mode: AuthMode;
  secret: string;
  /** `AUTH_STAFF`. */
  staff: string | undefined;
  /** `AUTH_DOMAINS`. */
  domains: string | undefined;
  /** Returns false when a configured mail server refused the message (A86). */
  deliver: (email: string, code: string) => void | false | Promise<void | false>;
  /** Mark the session cookie `Secure`: the browser then sends it only over https (or to localhost). */
  secureCookie: boolean;
  /** `AUTH_TEST_CODE` and `AUTH_TEST_CODE_UNTIL` (auth.ts): a shared code for a closed test. */
  testCode?: TestCode | null;
  /** Where to keep which email each invite code belongs to. Default: memory only. */
  testOwnersFile?: string;
  /** `AUTH_GUEST=1`: anyone may look around as a new student (auth.ts, `guestIdentity`). */
  guest?: boolean;
  /** The clock, for tests. */
  now?: () => number;
}

export function sendJson(res: ServerResponse, status: number, body: unknown, cookie?: string): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  if (cookie) res.setHeader("Set-Cookie", cookie);
  res.end(JSON.stringify(body));
}

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((done) => {
    let raw = "";
    let tooBig = false;
    req.on("data", (chunk) => {
      if (tooBig) return;
      raw += chunk;
      tooBig = raw.length > 4096;
    });
    req.on("end", () => {
      if (tooBig) return done({});
      try {
        done(Object(JSON.parse(raw || "{}")));
      } catch {
        done({});
      }
    });
  });
}

/** A handler for any request whose path starts with `/auth/`. */
export function signInRoutes(options: DoorOptions): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const { mode, secret, deliver } = options;
  const staff = staffList(options.staff);
  const domains = mode === "email" ? domainList(options.domains) : null;
  const codes = new CodeBook(secret);
  const now = options.now ?? Date.now;
  const guest = mode === "email" && options.guest === true;
  const owners = new TestCodeOwners(options.testOwnersFile ?? null);
  const testing = () => mode === "email" && testCodeActive(options.testCode, now());
  /** The code this student can sign in with next time: the invite code they came with, or the
   *  one an emailed sign-in gave them. Only while invite codes work, and never for staff. */
  const codeOf = (email: string): string | null => {
    if (!testing() || options.testCode?.kind !== "invite" || !email || staff.has(normaliseEmail(email))) return null;
    const held = owners.inviteOf(email, options.testCode.codes) ?? (owners.proven(email) ? personalCode(email, secret) : null);
    return held && shownCode(held);
  };
  const outsideDomains = () => {
    const endings = Array.from(domains ?? [], (domain) => `@${domain}`);
    const allowed = new Intl.ListFormat("en", { type: "disjunction" }).format(endings);
    return `Use an email address ending in ${allowed} to sign in.`;
  };
  const cookie = (value: string, maxAge: number) =>
    `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${options.secureCookie ? "; Secure" : ""}`;

  return async (req, res) => {
    const path = (req.url ?? "").split("?")[0];
    if (req.method === "GET" && path === "/auth/me") {
      const who = verify(cookieValue(req.headers.cookie), secret);
      const session = who && { role: who.role, subject: who.subject, email: who.email };
      // `testing` only while a testing code works. A code is only ever shown to the student whose it is.
      const code = who && codeOf(who.email);
      return sendJson(res, 200, {
        mode,
        session,
        ...(testing() && { testing: true }),
        ...(guest && { guest: true }),
        ...(code && { code }),
      });
    }
    if (req.method === "POST" && path === "/auth/signout") return sendJson(res, 200, { signed_out: true }, cookie("", 0));
    if (mode !== "email") return sendJson(res, 404, { detail: "Sign-in codes are off (AUTH_MODE=demo)." });
    if (guest && req.method === "POST" && path === "/auth/guest") {
      const who = guestIdentity(now());
      return sendJson(
        res,
        200,
        { session: { role: who.role, subject: who.subject, email: who.email } },
        cookie(sign(who, secret), SESSION_TTL_S),
      );
    }
    const body = await readJson(req);
    const email = String(body.email ?? "");
    if (req.method === "POST" && path === "/auth/code") {
      if (looksLikeEmail(email) && !mayAskForCode(email, domains, staff)) {
        return sendJson(res, 403, { detail: outsideDomains() });
      }
      const out = codes.issue(email);
      if ("code" in out) {
        if ((await deliver(email, out.code)) === false) {
          // A86: never "sent" when it wasn't. Forget the code so the student can ask again at once.
          codes.forget(email);
          return sendJson(res, 503, { detail: "We couldn't send the code just now. Try again in a minute." });
        }
        return sendJson(res, 202, { sent: true });
      }
      return sendJson(res, out.status, { detail: out.message });
    }
    if (req.method === "POST" && path === "/auth/verify") {
      const given = String(body.code ?? "");
      const matched = matchTestCode(options.testCode, given, now());
      if (matched) {
        if (!looksLikeEmail(email)) return sendJson(res, 422, { detail: "That doesn't look like an email address." });
        if (staff.has(normaliseEmail(email))) {
          return sendJson(res, 403, { detail: "Staff sign in with the code sent to their email, not an invite code." });
        }
        if (!mayAskForCode(email, domains, staff)) return sendJson(res, 403, { detail: outsideDomains() });
        if (options.testCode?.kind === "invite") {
          const claimed = owners.claim(matched, email, options.testCode.codes);
          if (claimed === "code-taken") {
            return sendJson(res, 403, { detail: "This invite code already belongs to another email. Ask the WePrepare team for your own." });
          }
          if (claimed === "email-taken") {
            return sendJson(res, 403, { detail: "This email already uses a different invite code. Enter that one, or ask the WePrepare team." });
          }
          if (claimed === "email-proven") {
            return sendJson(res, 403, { detail: "This email has its own code, shown in Settings under Account. Enter that one, or leave this empty and we'll email you a code." });
          }
        }
        const who = identityOf(email, staff);
        console.warn(`[shell] signed in with the testing code: ${who.email}`);
        return sendJson(
          res,
          200,
          { session: { role: who.role, subject: who.subject, email: who.email } },
          cookie(sign(who, secret), SESSION_TTL_S),
        );
      }
      // The code an emailed sign-in gave this email: theirs alone, so it opens nobody else's account.
      const own =
        options.testCode?.kind === "invite" &&
        testing() &&
        looksLikeEmail(email) &&
        isPersonalCode(email, given, secret) &&
        owners.proven(email) &&
        !staff.has(normaliseEmail(email)) &&
        mayAskForCode(email, domains, staff);
      if (own) {
        const who = identityOf(email, staff);
        return sendJson(
          res,
          200,
          { session: { role: who.role, subject: who.subject, email: who.email } },
          cookie(sign(who, secret), SESSION_TTL_S),
        );
      }
      // While testing codes work, a typed code that is not six digits was meant as a testing code.
      if (testing() && !/^\d{6}$/.test(given.trim())) {
        return sendJson(res, 401, { detail: "That invite code isn't right. Check it with the WePrepare team and try again." });
      }
      const checked = codes.check(email, given);
      if (!checked.ok) return sendJson(res, checked.status, { detail: checked.message });
      let first = false;
      try {
        first = owners.prove(email);
      } catch (error) {
        // The student proved who they are: a full disk must not keep them out.
        console.warn(`[shell] could not note an emailed sign-in: ${(error as Error).message}`);
      }
      const who = identityOf(email, staff);
      // Shown once, the first time; after that it is in Settings.
      const code = first ? codeOf(email) : null;
      return sendJson(
        res,
        200,
        { session: { role: who.role, subject: who.subject, email: who.email }, ...(code && { code }) },
        cookie(sign(who, secret), SESSION_TTL_S),
      );
    }
    return sendJson(res, 404, { detail: "No such sign-in step." });
  };
}
