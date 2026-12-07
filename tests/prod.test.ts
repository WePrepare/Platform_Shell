/**
 * The production server (server/prod.ts, Deployment_Analysis FINDINGS B1): the
 * built shell, the sign-in door and the `/v1` proxy, without the Vite dev
 * server. Real HTTP, with a stand-in for each backend that says what reached it.
 *
 *   npm test
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createShell } from "../server/prod.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const listen = (server: Server) =>
  new Promise<number>((done) => server.listen(0, "127.0.0.1", () => done((server.address() as AddressInfo).port)));

/* ── stand-in backends ─────────────────────────────────────────────────── */

const backends: Server[] = [];
async function backend(mod: string): Promise<number> {
  const server = createServer((req, res) => {
    if (req.url === "/stream") {
      // First chunk now, the end only much later: a buffering proxy would stall.
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write("data: one\n\n");
      setTimeout(() => res.end(), 3000).unref();
      return;
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.writeHead(req.method === "POST" ? 201 : 200, { "Content-Type": "application/json", "X-From": mod });
      res.end(JSON.stringify({ mod, method: req.method, url: req.url, headers: req.headers, body }));
    });
  });
  backends.push(server);
  return listen(server);
}

const api: Record<string, number> = {};
for (const mod of ["m01", "m02", "m03", "m07", "m13", "audit"]) api[mod] = await backend(mod);
// A port with nothing on it.
const gone = createServer();
api.m05 = await listen(gone);
await new Promise((done) => gone.close(done));

const routes = {
  api,
  owner: { resumes: "m01", jds: "m02", "coding-profiles": "m03", coding: "m07", deps: "m13", bank: "m05" },
  screenOwner: { jd: "m02" },
  frames: ["https://gd.college.test"],
};

/* ── a built app, and a secret beside it that must stay unreachable ────── */

const root = mkdtempSync(join(tmpdir(), "shell-prod-"));
const dist = join(root, "dist");
mkdirSync(join(dist, "assets"), { recursive: true });
const inline = "document.documentElement.dataset.theme = 'dark';";
writeFileSync(
  join(dist, "index.html"),
  `<!doctype html><title>shell</title><script>${inline}</script><script type="module" src="/assets/app-1a2b.js"></script>`,
);
writeFileSync(join(dist, "assets", "app-1a2b.js"), "console.log('app')");
writeFileSync(join(dist, "logo.png"), "png");
writeFileSync(join(dist, ".routes.json"), JSON.stringify(routes));
writeFileSync(join(root, "secret.txt"), "TOP-SECRET");

const sent: Record<string, string> = {};
const shell = createShell({
  dist,
  routes,
  secret: "test-secret",
  staff: "ops@college.edu:admin",
  deliver: (email, code) => void (sent[email] = code),
  auditToken: "audit-token",
});
const port = await listen(shell);

/* ── the client: raw paths, so nothing is normalised before it arrives ── */

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  text: string;
  json: any;
}
function call(path: string, options: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
  return new Promise<Reply>((done, fail) => {
    const req = request(
      { host: "127.0.0.1", port, path, method: options.method ?? "GET", headers: options.headers, agent: false },
      (res) => {
        let text = "";
        res.on("data", (c) => (text += c));
        res.on("end", () => {
          let json: any = null;
          try {
            json = JSON.parse(text);
          } catch {
            /* not JSON */
          }
          done({ status: res.statusCode ?? 0, headers: res.headers, text, json });
        });
      },
    );
    req.on("error", fail);
    req.end(options.body);
  });
}
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  call(path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

/* ── the built app ─────────────────────────────────────────────────────── */

const home = await call("/");
check("/ is the app", [home.status, home.text.includes("<title>shell</title>")], [200, true]);
check("served as HTML, never cached", [home.headers["content-type"], home.headers["cache-control"]], ["text/html; charset=utf-8", "no-cache"]);
check("no sniffing", home.headers["x-content-type-options"], "nosniff");
check("interview URLs stay on this site", home.headers["referrer-policy"], "same-origin");
const csp = Object.fromEntries(
  String(home.headers["content-security-policy"] ?? "")
    .split(";")
    .map((d) => d.trim().split(" "))
    .map(([name, ...values]) => [name, values]),
);
const hash = `'sha256-${createHash("sha256").update(inline).digest("base64")}'`;
check("the page's own inline script may run", csp["script-src"]?.includes(hash), true);
check("no other inline script, and no eval", csp["script-src"]?.filter((v: string) => v === "'unsafe-inline'" || v === "'unsafe-eval'"), []);
check("only this site frames it", csp["frame-ancestors"], ["'self'"]);
check("it frames what the build says", csp["frame-src"], ["'self'", "https://gd.college.test"]);
check("no plugins", csp["object-src"], ["'none'"]);
check("a screen's URL is the app too", (await call("/jd/123?x=1")).text.includes("<title>shell</title>"), true);

const asset = await call("/assets/app-1a2b.js");
check("an asset", [asset.status, asset.headers["content-type"], asset.text], [200, "text/javascript; charset=utf-8", "console.log('app')"]);
check("a hashed asset is cached for good", asset.headers["cache-control"], "public, max-age=31536000, immutable");
check("a missing asset is not the app", (await call("/assets/nope.js")).status, 404);
check("a folder is not listed", (await call("/assets/")).text === home.text, true);

for (const path of ["/..%2fsecret.txt", "/%2e%2e/secret.txt", "/../secret.txt", "/assets/..%5c..%5csecret.txt", "/assets/%2e%2e%2f%2e%2e%2fsecret.txt"]) {
  check(`no way out of dist: ${path}`, (await call(path)).text.includes("TOP-SECRET"), false);
}
check("dotfiles are not served", (await call("/.routes.json")).status, 404);
check("a malformed path is refused", (await call("/%zz")).status, 400);
check("and the server is still up", (await call("/")).status, 200);
check("the app is read-only", (await call("/", { method: "DELETE" })).status, 405);

/* ── the door ──────────────────────────────────────────────────────────── */

const nobody = await call("/auth/me");
check("email mode, always", nobody.json, { mode: "email", session: null });
check("never cached", nobody.headers["cache-control"], "no-store");

check("a code is sent", (await post("/auth/code", { email: "riya@x.edu" })).status, 202);
check("a wrong code is refused", (await post("/auth/verify", { email: "riya@x.edu", code: sent["riya@x.edu"] === "000000" ? "111111" : "000000" })).status, 401);
const verified = await post("/auth/verify", { email: "riya@x.edu", code: sent["riya@x.edu"] });
const setCookie = String(verified.headers["set-cookie"]);
check("the right code signs in", [verified.status, verified.json?.session?.role], [200, "student"]);
check("the cookie is locked down", ["HttpOnly", "SameSite=Strict", "Secure", "Path=/"].filter((f) => !setCookie.includes(f)), []);
const student = setCookie.split(";")[0]!;
const subject = verified.json.session.subject as string;
check("the cookie says who", (await call("/auth/me", { headers: { Cookie: student } })).json.session.email, "riya@x.edu");
const out = await call("/auth/signout", { method: "POST" });
check("signing out clears it", [out.status, String(out.headers["set-cookie"]).includes("Max-Age=0")], [200, true]);
check("no such step", (await post("/auth/other", {})).status, 404);
check("a huge body is not an email", (await post("/auth/code", { email: "a@b.co", pad: "x".repeat(10_000) })).status, 422);

await post("/auth/code", { email: "ops@college.edu" });
const staffCookie = String((await post("/auth/verify", { email: "ops@college.edu", code: sent["ops@college.edu"] })).headers["set-cookie"]).split(";")[0]!;

/* ── the proxy ─────────────────────────────────────────────────────────── */

const forged = {
  "X-Role": "admin",
  "X-Candidate-Id": "someone-else",
  "X-Service-Secret": "guess",
  "X-Identity": "forged",
  "X-Service-Token": "guess",
};
const identity = (r: Reply) =>
  ["x-role", "x-candidate-id", "x-service-secret", "x-identity", "x-service-token"].map((h) => r.json.headers[h] ?? null);

const resumes = await call("/v1/resumes/42?full=1", { headers: forged });
check("routed by noun, path unchanged", [resumes.json.mod, resumes.json.url], ["m01", "/v1/resumes/42?full=1"]);
check("the backend sees its own host", resumes.json.headers.host, `127.0.0.1:${api.m01}`);
check("the browser's identity is removed", identity(resumes), [null, null, null, null, null]);
const mine = await call("/v1/resumes", { headers: { ...forged, Cookie: student } });
check("the cookie's identity is put in its place", identity(mine), ["student", subject, null, null, null]);
check("coding-profiles is not coding", (await call("/v1/coding-profiles/refresh")).json.mod, "m03");
check("coding is", (await call("/v1/coding?x")).json.mod, "m07");

const created = await post("/v1/jds", { title: "SDE" });
check("a POST goes through whole", [created.status, created.json.method, created.json.body, created.headers["x-from"]], [201, "POST", '{"title":"SDE"}', "m02"]);

for (const path of ["/v1/nothing", "/v1/codingx", "/v1/constructor", "/v1", "/sys/m99/health", "/sys/m01x", "/sys/__proto__/x"]) {
  const reply = await call(path);
  check(`nobody's: ${path}`, [reply.status, typeof reply.json?.detail], [404, "string"]);
}

const health = await call("/sys/m01/health?deep=1", { headers: forged });
check("/sys/<mod> drops the prefix", [health.json.mod, health.json.url], ["m01", "/health?deep=1"]);
check("and strips identity too", identity(health), [null, null, null, null, null]);

check("deps: the screen asking decides", (await call("/v1/deps", { headers: { Referer: "https://prep.example/jd/9" } })).json.mod, "m02");
check("deps: otherwise the table", (await call("/v1/deps", { headers: { Referer: "not a url" } })).json.mod, "m13");

/* The audit token is the door's own credential: lent to staff, to nobody else. */
const asStaff = await call("/sys/audit/v1/traces", { headers: { Cookie: staffCookie } });
check("staff read the ledger", [asStaff.json.url, asStaff.json.headers["x-service-token"]], ["/v1/traces", "audit-token"]);
check("a student does not", (await call("/sys/audit/v1/traces", { headers: { Cookie: student } })).json.headers["x-service-token"] ?? null, null);
check("nor a stranger with a guess", (await call("/sys/audit/v1/traces", { headers: forged })).json.headers["x-service-token"] ?? null, null);

const down = await call("/v1/bank/health");
check("a backend that is down", [down.status, typeof down.json?.detail], [502, "string"]);

const first = await new Promise<string>((done) => {
  const timer = setTimeout(() => done("nothing within 1s"), 1000);
  const req = request({ host: "127.0.0.1", port, path: "/sys/m01/stream", agent: false }, (res) => {
    res.once("data", (c) => {
      clearTimeout(timer);
      done(String(c));
      req.destroy();
    });
  });
  req.on("error", () => {});
  req.end();
});
check("a stream arrives as it is written", first, "data: one\n\n");

shell.closeAllConnections();
shell.close();
for (const server of backends) {
  server.closeAllConnections();
  server.close();
}
rmSync(root, { recursive: true, force: true });
