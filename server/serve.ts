/**
 * `npm start`: the production server (./prod.ts) on the built app.
 *
 *   npm run build
 *   npm start
 *
 * SHELL_DIST (dist), PORT (4173), SHELL_HOST (127.0.0.1), AUTH_SECRET,
 * AUTH_STAFF, AUDIT_SERVICE_TOKEN.
 */
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { authSecret, deliverToOutbox } from "./auth.ts";
import { createShell, type Routes } from "./prod.ts";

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

if (!env.AUTH_SECRET?.trim()) {
  console.warn("[shell] AUTH_SECRET is not set: everyone signs in again after a restart.");
}
console.warn(`[shell] no mail transport yet: sign-in codes are written to this console and ${outbox}`);

const server = createShell({
  dist,
  routes,
  secret: authSecret(env),
  staff: env.AUTH_STAFF,
  deliver: deliverToOutbox(outbox),
  auditToken: env.AUDIT_SERVICE_TOKEN?.trim() || undefined,
});
server.listen(Number(env.PORT ?? 4173), env.SHELL_HOST || "127.0.0.1", () => {
  const { address, port } = server.address() as AddressInfo;
  console.log(`[shell] listening on http://${address}:${port}`);
});
