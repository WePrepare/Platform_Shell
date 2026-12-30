/**
 * The production server (server/prod.ts, Deployment_Analysis FINDINGS B1): the
 * built shell, the sign-in door and the `/v1` proxy, without the Vite dev
 * server. Real HTTP, with a stand-in for each backend that says what reached it.
 *
 *   npm test
 */
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, request, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

import { identityOf, sign, verifyIdentity } from "../server/auth.ts";
import { createShell, encodingFor } from "../server/prod.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const listen = (server: Server) =>
  new Promise<number>((done) => server.listen(0, "127.0.0.1", () => done((server.address() as AddressInfo).port)));

/* ── stand-in backends ─────────────────────────────────────────────────── */

const backends: Server[] = [];
/** How many requests got through to any module. */
let reached = 0;
async function backend(mod: string): Promise<number> {
  const server = createServer((req, res) => {
    reached++;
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
for (const mod of ["m01", "m02", "m03", "m07", "m13", "m14", "audit"]) api[mod] = await backend(mod);
// A port with nothing on it.
const gone = createServer();
api.m05 = await listen(gone);
await new Promise((done) => gone.close(done));

const routes = {
  api,
  owner: { resumes: "m01", jds: "m02", "coding-profiles": "m03", coding: "m07", deps: "m13", bank: "m05", gd: "m14" },
  screenOwner: { jd: "m02" },
  frames: ["https://gd.college.test"],
};

/* ── a built app, and a secret beside it that must stay unreachable ────── */

const root = mkdtempSync(join(tmpdir(), "shell-prod-"));
// As the deployer leaves it: builds side by side, and a link to the live one.
const dist = join(root, "current");
const earlier = join(root, "shell-old");
mkdirSync(join(root, "shell-new"));
mkdirSync(join(earlier, "assets"), { recursive: true });
symlinkSync(join(root, "shell-new"), dist, "junction");
writeFileSync(join(earlier, "assets", "face-0ld1.js"), "console.log('old')");
writeFileSync(join(earlier, "secret.txt"), "TOP-SECRET");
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
const logged: Record<string, unknown>[] = [];
const shell = createShell({
  dist,
  routes,
  secret: "test-secret",
  staff: "ops@college.edu:admin",
  domains: "x.edu",
  // bounce@x.edu: a configured mail server that refuses (A86).
  deliver: (email, code) => (email === "bounce@x.edu" ? false : void (sent[email] = code)),
  auditToken: "audit-token",
  identitySecret: "identity-secret",
  log: (line) => void logged.push(line),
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
check("a different frame gets no connection permission", csp["connect-src"]?.includes("https://gd.college.test"), false);
const gdOrigin = "https://gd.weprepare.tech";
const probeShell = createShell({
  dist,
  routes: { ...routes, frames: [gdOrigin, gdOrigin + ".example.test"] },
  secret: "test-secret",
  domains: "x.edu",
  identitySecret: "identity-secret",
  deliver: () => {},
});
try {
  const probePort = await listen(probeShell);
  const response = await fetch(`http://127.0.0.1:${probePort}/`, { method: "HEAD" });
  const connect = response.headers.get("content-security-policy")?.split(";").map((s) => s.trim()).find((s) => s.startsWith("connect-src "));
  check("only the exact GD origin can be probed", connect?.split(" ").slice(1), [...csp["connect-src"], gdOrigin]);
} finally {
  probeShell.close();
}
check("no plugins", csp["object-src"], ["'none'"]);
check("a screen's URL is the app too", (await call("/jd/123?x=1")).text.includes("<title>shell</title>"), true);

const asset = await call("/assets/app-1a2b.js");
check("an asset", [asset.status, asset.headers["content-type"], asset.text], [200, "text/javascript; charset=utf-8", "console.log('app')"]);
check("a hashed asset is cached for good", asset.headers["cache-control"], "public, max-age=31536000, immutable");
/* Compressed for a browser that takes it (25 Dec 2026): the first page was 2.5 MB of plain text. */
const big = "export const words = 'interview';\n".repeat(400);
writeFileSync(join(dist, "assets", "big-3c4d.js"), big);
const raw = (accept: string, method = "GET") =>
  new Promise<{ headers: IncomingHttpHeaders; body: Buffer }>((done, fail) => {
    const req = request({ host: "127.0.0.1", port, path: "/assets/big-3c4d.js", method, headers: { "Accept-Encoding": accept } }, (res) => {
      const parts: Buffer[] = [];
      res.on("data", (c) => parts.push(c)).on("end", () => done({ headers: res.headers, body: Buffer.concat(parts) }));
    });
    req.on("error", fail).end();
  });
const br = await raw("gzip, deflate, br, zstd");
check("brotli when the browser takes it", [br.headers["content-encoding"], brotliDecompressSync(br.body).toString() === big], ["br", true]);
check("its length is what was sent, and small", [Number(br.headers["content-length"]) === br.body.length, br.body.length < big.length / 4], [true, true]);
check("still cached for good, and per encoding", [br.headers["cache-control"], br.headers.vary], ["public, max-age=31536000, immutable", "Accept-Encoding"]);
const gz = await raw("gzip");
check("gzip otherwise", [gz.headers["content-encoding"], gunzipSync(gz.body).toString() === big], ["gzip", true]);
const plainFile = await raw("identity");
check("plain when it takes neither", [plainFile.headers["content-encoding"], plainFile.body.toString() === big], [undefined, true]);
const head = await raw("br", "HEAD");
check("HEAD says the same and sends nothing", [head.headers["content-encoding"], head.headers["content-length"], head.body.length], ["br", br.headers["content-length"], 0]);
check("a refusal is a refusal", [encodingFor("br;q=0, gzip"), encodingFor("br;q=0,gzip;q=0"), encodingFor(undefined)], ["gzip", null, null]);
const bigger = big + "export const more = 1;\n";
writeFileSync(join(dist, "assets", "big-3c4d.js"), bigger);
check("a changed file is compressed again", brotliDecompressSync((await raw("br")).body).toString() === bigger, true);
const kept = await call("/assets/face-0ld1.js");
check("a page open during an update still gets its files", [kept.status, kept.text], [200, "console.log('old')"]);
check("only assets come from an earlier build", (await call("/secret.txt")).text.includes("TOP-SECRET"), false);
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

const refused = await post("/auth/code", { email: "someone@gmail.com" });
check(
  "another domain gets no code",
  [refused.status, refused.json?.detail, sent["someone@gmail.com"] ?? null],
  [403, "Use an email address ending in @x.edu to sign in.", null],
);
check("a code is sent", (await post("/auth/code", { email: "riya@x.edu" })).status, 202);
// A86 (24 Dec audit): a refused send is never "sent", and asking again isn't held to the 30 s resend wait.
const bounced = await post("/auth/code", { email: "bounce@x.edu" });
check("a refused email is not reported as sent", [bounced.status, bounced.json?.detail], [503, "We couldn't send the code just now. Try again in a minute."]);
check("and it can be asked again at once", (await post("/auth/code", { email: "bounce@x.edu" })).status, 503);
const wrong = await post("/auth/verify", { email: "riya@x.edu", code: sent["riya@x.edu"] === "000000" ? "111111" : "000000" });
check("a wrong code is refused with a next step", [wrong.status, wrong.json?.detail], [401, "That code isn't right. Check the six digits and try again."]);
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
  "X-Candidate-Scope": "someone-else",
};
/** What a module sees. The signed X-Identity is shown as "signed" when it verifies. */
const identity = (r: Reply) =>
  ["x-role", "x-candidate-id", "x-service-secret", "x-identity", "x-service-token", "x-candidate-scope"].map((h) =>
    h === "x-identity" ? (verifyIdentity(r.json.headers[h], "identity-secret") ? "signed" : (r.json.headers[h] ?? null)) : (r.json.headers[h] ?? null),
  );

/* No session, no module: nothing is forwarded. */
const before = reached;
const expired = `ai_session=${sign(identityOf("riya@x.edu", new Map(), Date.now() - 13 * 3600_000), "test-secret")}`;
const foreign = `ai_session=${sign(identityOf("riya@x.edu", new Map()), "another-secret")}`;
for (const [who, headers] of [["no cookie", forged], ["expired", { Cookie: expired }], ["another secret", { Cookie: foreign }]] as const) {
  for (const path of ["/v1/resumes", "/sys/m01/health", "/v1/nothing", "/v1"]) {
    const r = await call(path, { headers });
    check(`${who}: ${path}`, [r.status, r.json?.detail], [401, "Sign in first."]);
  }
}
check("nor a POST", (await post("/v1/jds", { title: "SDE" })).status, 401);
for (const path of ["//v1/resumes", "/V1/resumes", "/%76%31/resumes"]) await call(path);
await call("/sys/m01/ws", { headers: { Connection: "Upgrade", Upgrade: "websocket" } }).catch(() => {});
check("none of that reached a module", reached - before, 0);

const signedIn = { Cookie: student };
const resumes = await call("/v1/resumes/42?full=1", { headers: { ...forged, ...signedIn } });
check("routed by noun, path unchanged", [resumes.json.mod, resumes.json.url], ["m01", "/v1/resumes/42?full=1"]);
check("the backend sees its own host", resumes.json.headers.host, `127.0.0.1:${api.m01}`);
check("the cookie's identity replaces the browser's", identity(resumes), ["student", subject, null, "signed", null, null]);
check("coding-profiles is not coding", (await call("/v1/coding-profiles/refresh", { headers: signedIn })).json.mod, "m03");
check("coding is", (await call("/v1/coding?x", { headers: signedIn })).json.mod, "m07");

const created = await post("/v1/jds", { title: "SDE" }, signedIn);
check("a POST goes through whole", [created.status, created.json.method, created.json.body, created.headers["x-from"]], [201, "POST", '{"title":"SDE"}', "m02"]);

for (const path of ["/v1/nothing", "/v1/codingx", "/v1/constructor", "/v1", "/sys/m99/health", "/sys/m01x", "/sys/__proto__/x"]) {
  const reply = await call(path, { headers: signedIn });
  check(`nobody's: ${path}`, [reply.status, typeof reply.json?.detail], [404, "string"]);
}

// Group Discussion is its own app with its own accounts: only what the shell's pages ask of it is forwarded.
for (const path of ["/sys/m14/health", "/sys/m14/v1/deps", "/v1/gd/candidate/abc-1", "/sys/m14/api/v1/auth/platform"]) {
  check(`${path} is forwarded`, (await call(path, { headers: signedIn })).json?.mod ?? null, "m14");
}
const before14 = reached;
for (const path of ["/sys/m14", "/sys/m14/api/v1/auth/register", "/sys/m14/api/v1/topics/suggest", "/sys/m14/health/../api/v1/auth/register", "/sys/m14/%61pi/v1/auth/register", "/v1/gd/other"]) {
  check(`${path} is not`, (await call(path, { headers: signedIn })).status, 404);
}
check("and none of those reached it", reached, before14);
const health = await call("/sys/m01/health?deep=1", { headers: { ...forged, ...signedIn } });
check("/sys/<mod> drops the prefix", [health.json.mod, health.json.url], ["m01", "/health?deep=1"]);
check("and replaces identity too", identity(health), ["student", subject, null, "signed", null, null]);

check("deps: the screen asking decides", (await call("/v1/deps", { headers: { ...signedIn, Referer: "https://prep.example/jd/9" } })).json.mod, "m02");
check("deps: otherwise the table", (await call("/v1/deps", { headers: { ...signedIn, Referer: "not a url" } })).json.mod, "m13");

/* The audit token is the door's own credential: lent to staff, to nobody else. */
const asStaff = await call("/sys/audit/v1/traces", { headers: { Cookie: staffCookie } });
check("staff read the ledger", [asStaff.json.url, asStaff.json.headers["x-service-token"]], ["/v1/traces", "audit-token"]);
check("a student does not", (await call("/sys/audit/v1/traces", { headers: signedIn })).json.headers["x-service-token"] ?? null, null);
check("nor a stranger with a guess", (await call("/sys/audit/v1/traces", { headers: forged })).status, 401);

const down = await call("/v1/bank/health", { headers: signedIn });
check("a backend that is down", [down.status, typeof down.json?.detail, down.headers["retry-after"]], [503, "string", "5"]);

/* The signed identity is the cookie's, with a short life, and says who and what role. */
const claim = verifyIdentity(resumes.json.headers["x-identity"], "identity-secret");
check("the signed identity names the student", [claim?.role, claim?.sub], ["student", subject]);
check("it lasts a minute, not a session", (claim?.exp ?? 0) - Math.floor(Date.now() / 1000) <= 60, true);
check("another secret does not verify it", verifyIdentity(resumes.json.headers["x-identity"], "other"), null);
const staffClaim = verifyIdentity((await call("/sys/m01/health", { headers: { Cookie: staffCookie } })).json.headers["x-identity"], "identity-secret");
check("staff are signed as staff", staffClaim?.role, "admin");
check("a browser's own X-Identity is not passed on", (await call("/v1/resumes", { headers: { ...forged } })).status, 401);

/* Headers every response carries; HSTS only when the proxy in front says it is HTTPS. */
check("frames only from this site", home.headers["x-frame-options"], "SAMEORIGIN");
check("the microphone is this site's and the embedded app's, the rest are off", home.headers["permissions-policy"], `microphone=(self "https://gd.college.test"), camera=(self "https://gd.college.test"), geolocation=(), payment=(), usb=()`);
check("no HSTS over plain HTTP", home.headers["strict-transport-security"] ?? null, null);
const behindTls = await call("/", { headers: { "X-Forwarded-Proto": "https" } });
check("HSTS behind TLS", behindTls.headers["strict-transport-security"], "max-age=31536000; includeSubDomains");
check("API answers carry the headers too", (await call("/v1/resumes", { headers: signedIn })).headers["x-content-type-options"], "nosniff");

/* One structured line per proxied request, with no query string, cookie or identity in it. */
const line = logged.find((l) => l.path === "/v1/resumes/42");
check("a request is logged", [line?.mod, line?.status, line?.method, typeof line?.ms], ["m01", 200, "GET", "number"]);
check("without its query or any secret", JSON.stringify(logged).match(/full=1|test-secret|ai_session|someone-else/), null);
check("a refusal is logged too", logged.some((l) => l.status === 401 && l.mod === null), true);
check("a down backend is logged as 503", logged.some((l) => l.status === 503 && l.mod === "m05"), true);

const first = await new Promise<string>((done) => {
  const timer = setTimeout(() => done("nothing within 1s"), 1000);
  const req = request({ host: "127.0.0.1", port, path: "/sys/m01/stream", headers: signedIn, agent: false }, (res) => {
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
