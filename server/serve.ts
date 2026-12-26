/**
 * `npm start`: the production server (./prod.ts) on the built app.
 *
 *   npm run build
 *   npm start
 *
 * SHELL_DIST (dist), PORT (4173), SHELL_HOST (127.0.0.1), AUTH_SECRET,
 * AUTH_STAFF, AUTH_DOMAINS (required), AUDIT_SERVICE_TOKEN, and for a closed
 * test AUTH_TEST_CODES (or AUTH_TEST_CODE) + AUTH_TEST_CODE_UNTIL: auth.ts.
 * AUTH_GUEST=1 adds "Explore as guest". SHELL_PUBLIC_URL is the address put in emails
 * (default https://app.weprepare.tech).
 */
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { MIN_SECRET_LENGTH, authSecret, domainList, identitySecret, testCodeFrom } from "./auth.ts";
import { externalAddresses, openPorts } from "./exposure.ts";
import { createCodeDelivery, createMailer } from "./mail.ts";
import { createShell, type Routes } from "./prod.ts";
import { keepReminding } from "./resumeReminders.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const env = process.env;
const dist = resolve(env.SHELL_DIST || join(here, "..", "dist"));
const outbox = resolve(here, "..", ".run", "auth_outbox.log");

let routes: Routes;
try {
  routes = JSON.parse(readFileSync(join(dist, ".routes.json"), "utf8")) as Routes;
} catch {
  console.error(`[shell] no routing tables in ${dist}. Build the app first: npm run build`);
  process.exit(1);
}

/* Unset would let any address in, so it is an error rather than a default. */
let problem = "AUTH_DOMAINS is not set";
try {
  if (domainList(env.AUTH_DOMAINS)) problem = "";
} catch (error) {
  problem = (error as Error).message;
}
if (problem) {
  console.error(`[shell] ${problem}. Name the email domains that may sign in, e.g. AUTH_DOMAINS=college.edu (or * for any).`);
  process.exit(1);
}

/* A secret made up at start would sign everyone out on every restart, and two shells
 * would reject each other's cookies. So it is set, and long, unless asked otherwise. */
const given = env.AUTH_SECRET?.trim();
if (!given && env.AUTH_ALLOW_EPHEMERAL_SECRET !== "1") {
  console.error("[shell] AUTH_SECRET is not set. Set it to a long random value (shared by every shell instance), or set AUTH_ALLOW_EPHEMERAL_SECRET=1 for a throwaway run.");
  process.exit(1);
}
if (given && given.length < MIN_SECRET_LENGTH) {
  console.error(`[shell] AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
  process.exit(1);
}
if (!given) console.warn("[shell] AUTH_SECRET is not set: sessions end when the shell restarts.");
const secret = authSecret(env);
const deliver = createCodeDelivery({ file: outbox, env });
const mailed = env.MAIL_TRANSPORT?.trim().toLowerCase() === "ses" ? "through SES" : env.SMTP_HOST ? "over SMTP" : "";
console.warn(mailed ? `[shell] sign-in codes are emailed ${mailed}; delivery failures go to ${outbox}` : `[shell] no mail transport: sign-in codes are written to this console and ${outbox}`);

const testing = testCodeFrom(env);
const testOwners = resolve(here, "..", ".run", "test_code_owners.json");
if (testing.problem) console.error(`[shell] testing code OFF: ${testing.problem}.`);
if (testing.test) {
  const until = new Date(testing.test.until).toISOString();
  console.warn(
    testing.test.kind === "invite"
      ? `[shell] TESTING: ${testing.test.codes.length} invite codes sign students in until ${until}; each belongs to the first email that uses it (${testOwners})`
      : `[shell] TESTING: anyone with the shared testing code signs in as any student email until ${until}`,
  );
}

const guest = env.AUTH_GUEST?.trim() === "1";
if (guest) console.warn("[shell] GUEST: anyone who can reach this site can explore it as a new student (AUTH_GUEST=1).");

const server = createShell({
  dist,
  routes,
  secret,
  identitySecret: identitySecret(env, secret),
  log: (line) => console.log(JSON.stringify(line)),
  staff: env.AUTH_STAFF,
  domains: env.AUTH_DOMAINS,
  deliver,
  auditToken: env.AUDIT_SERVICE_TOKEN?.trim() || undefined,
  testCode: testing.test,
  testOwnersFile: testOwners,
  problemReportsFile: resolve(here, "..", ".run", "problem_reports.json"),
  activityFile: resolve(here, "..", ".run", "activity.json"),
  teamNewsFile: resolve(here, "..", ".run", "team_news.json"),
  guest,
});
/* A resume unused for 12 months is deleted, after reminders. Only this server knows both who is due and their email. */
if (routes.api.m01) {
  keepReminding({
    port: routes.api.m01,
    idSecret: identitySecret(env, secret),
    ownersFile: testOwners,
    send: createMailer({ env }),
    site: env.SHELL_PUBLIC_URL?.trim() || "https://app.weprepare.tech",
  });
}

server.listen(Number(env.PORT ?? 4173), env.SHELL_HOST || "127.0.0.1", () => {
  const { address, port } = server.address() as AddressInfo;
  console.log(`[shell] listening on http://${address}:${port}`);
  void openPorts(routes.api, externalAddresses()).then((found) => {
    for (const { mod, port, address } of found) {
      console.warn(`[shell] WARNING: ${mod} (port ${port}) answers on ${address}: anyone who can reach it skips sign-in. Bind it to 127.0.0.1.`);
    }
  });
});
