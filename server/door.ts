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
  identityOf,
  looksLikeEmail,
  mayAskForCode,
  sign,
  staffList,
  verify,
  type AuthMode,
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
  const cookie = (value: string, maxAge: number) =>
    `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${options.secureCookie ? "; Secure" : ""}`;

  return async (req, res) => {
    const path = (req.url ?? "").split("?")[0];
    if (req.method === "GET" && path === "/auth/me") {
      const who = verify(cookieValue(req.headers.cookie), secret);
      return sendJson(res, 200, { mode, session: who && { role: who.role, subject: who.subject, email: who.email } });
    }
    if (req.method === "POST" && path === "/auth/signout") return sendJson(res, 200, { signed_out: true }, cookie("", 0));
    if (mode !== "email") return sendJson(res, 404, { detail: "Sign-in codes are off (AUTH_MODE=demo)." });
    const body = await readJson(req);
    const email = String(body.email ?? "");
    if (req.method === "POST" && path === "/auth/code") {
      if (looksLikeEmail(email) && !mayAskForCode(email, domains, staff)) {
        const endings = Array.from(domains ?? [], (domain) => `@${domain}`);
        const allowed = new Intl.ListFormat("en", { type: "disjunction" }).format(endings);
        return sendJson(res, 403, { detail: `Use an email address ending in ${allowed} to sign in.` });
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
      const checked = codes.check(email, String(body.code ?? ""));
      if (!checked.ok) return sendJson(res, checked.status, { detail: checked.message });
      const who = identityOf(email, staff);
      return sendJson(
        res,
        200,
        { session: { role: who.role, subject: who.subject, email: who.email } },
        cookie(sign(who, secret), SESSION_TTL_S),
      );
    }
    return sendJson(res, 404, { detail: "No such sign-in step." });
  };
}
