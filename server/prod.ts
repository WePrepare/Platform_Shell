/**
 * The shell in production (Deployment_Analysis FINDINGS B1): one Node server
 * for the built app, the sign-in door and the `/v1` proxy. Until this, all
 * three but the first existed only inside the Vite dev server.
 *
 * It does what vite.config.ts does for a browser, with four differences, all in
 * the closed direction: sign-in is always by emailed code (there is no demo
 * mode here), nothing under `/v1` or `/sys` is proxied without a session, the
 * session cookie is `Secure`, and the audit service token is added only for a
 * signed-in member of staff.
 *
 * The routing tables stay in vite.config.ts. `vite build` writes them into the
 * build as `.routes.json`, so there is one copy to edit.
 *
 * It speaks plain HTTP and listens on 127.0.0.1: put TLS in front of it.
 */
import { createHash } from "node:crypto";
import { createReadStream, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import {
  createServer,
  request as httpRequest,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { basename, dirname, extname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants as zlib, gzip } from "node:zlib";

import {
  IDENTITY_HEADERS,
  TestCodeOwners,
  cookieValue,
  identityFor,
  identitySecret,
  signIdentity,
  staffList,
  verify,
  type TestCode,
} from "./auth.ts";
import { sendJson, signInRoutes } from "./door.ts";
import { ProblemReports, isProblemReports, problemReportRoutes } from "./problemReports.ts";
import { Activity, activityAnswer, isActivity } from "./activity.ts";
import { isTeamNews, teamNews, type Ask } from "./teamNews.ts";

/** What shrinks. Pictures, fonts and video are already compressed. */
const SHRINKS = new Set([".html", ".js", ".mjs", ".css", ".json", ".svg", ".txt", ".map", ".wasm", ".webmanifest"]);
type Encoding = "br" | "gzip";

/** The best encoding the browser takes. `q=0` is a refusal. */
export function encodingFor(accept: string | string[] | undefined): Encoding | null {
  const taken = new Map(
    String(accept ?? "")
      .toLowerCase()
      .split(",")
      .map((part) => {
        const [name, ...rest] = part.trim().split(";");
        const q = rest.map((r) => /^\s*q=([\d.]+)/.exec(r)?.[1]).find(Boolean);
        return [name!.trim(), q === undefined ? 1 : Number(q)] as const;
      }),
  );
  return (["br", "gzip"] as const).find((e) => (taken.get(e) ?? 0) > 0) ?? null;
}

/**
 * Built files, compressed once and kept (25 Dec 2026). The first page used to send 2.5 MB of
 * script and styles as they were; compressed they are about a quarter of that. One entry per file and
 * encoding, replaced when the file changes, so it can't outgrow the build.
 */
function compressor() {
  const kept = new Map<string, { stamp: string; body: Promise<Buffer> }>();
  const br = promisify(brotliCompress);
  const gz = promisify(gzip);
  return (file: string, stamp: string, encoding: Encoding): Promise<Buffer> => {
    const key = `${encoding} ${file}`;
    const have = kept.get(key);
    if (have?.stamp === stamp) return have.body;
    const body = readFile(file).then((raw) =>
      encoding === "br"
        ? br(raw, { params: { [zlib.BROTLI_PARAM_QUALITY]: 9, [zlib.BROTLI_PARAM_SIZE_HINT]: raw.length } })
        : gz(raw, { level: 9 }),
    );
    kept.set(key, { stamp, body });
    body.catch(() => kept.delete(key)); // a failed read is not remembered
    return body;
  };
}

export interface Routes {
  /** Module id to backend port, on 127.0.0.1. */
  api: Record<string, number>;
  /** `/v1/<noun>` to module id. */
  owner: Record<string, string>;
  /** A screen's first path segment to module id, for `/v1/deps`. */
  screenOwner: Record<string, string>;
  /** Other origins the app frames (`/gd` is Group Discussion's own web app). */
  frames?: string[];
}

export interface ShellOptions {
  dist: string;
  routes: Routes;
  secret: string;
  staff: string | undefined;
  domains: string | undefined;
  deliver: (email: string, code: string) => void | false | Promise<void | false>;
  auditToken: string | undefined;
  /** A shared or personal testing code (auth.ts, `testCodeFrom`). Default: none. */
  testCode?: TestCode | null;
  /** Offer "Explore as guest": no email or code (auth.ts, `guestIdentity`). Default: off. */
  guest?: boolean;
  /** Where the door keeps which email each invite code belongs to. */
  testOwnersFile?: string;
  /** Where the problems students report are kept. Default: memory only. */
  problemReportsFile?: string;
  /** Where it is kept which of the team's news each admin has read. Default: memory only. */
  teamNewsFile?: string;
  /** Where it is kept who used the app and when. Default: memory only. */
  activityFile?: string;
  /** Signs the X-Identity a module can verify. Default: derived from `secret`. */
  identitySecret?: string;
  /** One structured line per request to /auth, /v1 or /sys. Default: nothing. */
  log?: (line: Record<string, unknown>) => void;
}

const TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".wav": "audio/wav",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** Headers about one connection, not about the request: never passed on. */
const HOP_BY_HOP = ["connection", "keep-alive", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"];

/** Where Monaco, the code editor on /code, is loaded from. */
const CDN = "https://cdn.jsdelivr.net";

/** What the app's page may load and run. Inline scripts only by their hash. */
function contentPolicy(indexHtml: string, frames: readonly string[]): string {
  const inline = [...indexHtml.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
    // The browser hashes the script after turning CRLF into LF.
    (m) => `'sha256-${createHash("sha256").update(m[1]!.replace(/\r\n?/g, "\n")).digest("base64")}'`,
  );
  return Object.entries({
    "default-src": ["'self'"],
    "script-src": ["'self'", ...inline, "'wasm-unsafe-eval'", "blob:", CDN],
    "style-src": ["'self'", "'unsafe-inline'", CDN],
    "font-src": ["'self'", "data:", CDN],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "media-src": ["'self'", "data:", "blob:"],
    // GroupDiscussion probes the configured room before requesting signed tokens.
    "connect-src": ["'self'", "data:", "blob:", CDN, ...frames.filter((origin) => origin === "https://gd.weprepare.tech")],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["'self'", ...frames],
    "frame-ancestors": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
  })
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

const own = <T>(table: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined;

interface Target {
  mod: string;
  port: number;
  path: string;
}

/**
 * Backends the shell asks only named things of. Group Discussion (M14) is its own app with its own accounts, on
 * its own address: this server forwards what the shell's pages use there and nothing else.
 */
const ONLY: Record<string, RegExp> = {
  m14: /^\/(health|v1\/deps|v1\/gd\/candidate\/[\w-]+|api\/v1\/auth\/platform)$/,
};
const allowed = (to: Target): boolean => own(ONLY, to.mod)?.test(to.path.split("?")[0]!) ?? true;

/** Which backend a `/v1` or `/sys` URL goes to, and with what path. */
function target(routes: Routes, url: string, referer: string | undefined): Target | undefined {
  const sys = /^\/sys\/([^/?]+)(.*)$/.exec(url);
  if (sys) {
    const port = own(routes.api, sys[1]!);
    const rest = sys[2]!;
    return port ? { mod: sys[1]!, port, path: rest.startsWith("/") ? rest : `/${rest}` } : undefined;
  }
  const noun = /^\/v1\/([^/?]+)/.exec(url)?.[1];
  if (!noun) return undefined;
  let mod = own(routes.owner, noun);
  // Every module serves /v1/deps for itself: the screen asking says which one.
  if (noun === "deps" && referer) {
    try {
      mod = own(routes.screenOwner, new URL(referer).pathname.split("/")[1] ?? "") ?? mod;
    } catch {
      /* a malformed Referer keeps the default route */
    }
  }
  const port = mod ? own(routes.api, mod) : undefined;
  return port ? { mod: mod!, port, path: url } : undefined;
}

/** What a page may ask the browser for. Embedded apps (`frames`) get what the shell has. */
function permissionsPolicy(frames: readonly string[]): string {
  const self = ["self", ...frames.map((f) => `"${new URL(f).origin}"`)].join(" ");
  return `microphone=(${self}), camera=(${self}), geolocation=(), payment=(), usb=()`;
}

/**
 * A file of an earlier build, for a page that was open when an update went live. That page still asks for the
 * old build's names, which carry a hash, so a name can only ever mean one content. On 25 Dec an interview opened
 * before an update lost its interviewer's 3D face to this. The deployer keeps the last builds side by side, as
 * `shell-<random>`; a build that is not in such a folder has no earlier ones to look in.
 */
function earlierAsset(dist: string, path: string): string | null {
  const name = /^\/assets\/([\w.-]+)$/.exec(path)?.[1];
  if (!name) return null;
  try {
    const live = realpathSync(dist);
    if (!basename(live).startsWith("shell-")) return null;
    for (const build of readdirSync(dirname(live))) {
      if (!build.startsWith("shell-") || build === basename(live)) continue;
      const file = join(dirname(live), build, "assets", name);
      if (statSync(file, { throwIfNoEntry: false })?.isFile()) return file;
    }
  } catch {
    /* a build being tidied away while we look: missing */
  }
  return null;
}

export function createShell(options: ShellOptions): Server {
  const dist = resolve(options.dist);
  const { routes, secret, auditToken } = options;
  const idSecret = options.identitySecret ?? identitySecret({}, secret);
  const permissions = permissionsPolicy(routes.frames ?? []);
  const policy = contentPolicy(readFileSync(resolve(dist, "index.html"), "utf8"), routes.frames ?? []);
  const auth = signInRoutes({
    mode: "email",
    secret,
    staff: options.staff,
    domains: options.domains,
    deliver: options.deliver,
    secureCookie: true,
    testCode: options.testCode ?? null,
    testOwnersFile: options.testOwnersFile,
    guest: options.guest,
  });

  const reports = new ProblemReports(options.problemReportsFile ?? null);
  const activity = new Activity(options.activityFile ?? null);
  const staff = staffList(options.staff);
  const registered = () => new TestCodeOwners(options.testOwnersFile ?? null).emails().filter((email) => staff.get(email) !== "admin");
  const problemReports = problemReportRoutes({ secret, reports });

  /** One module asked as this person, as `proxy` would. A module that is down is a 503, as there. */
  const ask: Ask = async (who, mod, method, path) => {
    const port = own(routes.api, mod);
    const down = { status: 503, body: { detail: `The ${mod} service is not answering.` } };
    if (!port) return down;
    try {
      const answer = await fetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers: { "X-Role": who.role, "X-Candidate-Id": who.subject, "X-Identity": signIdentity(who, idSecret) },
        signal: AbortSignal.timeout(10_000),
      });
      return { status: answer.status, body: await answer.json() };
    } catch {
      return down;
    }
  };
  const news = teamNews({ reports: () => reports.all(), ask, file: options.teamNewsFile ?? null });

  function proxy(req: IncomingMessage, res: ServerResponse, to: Target): void {
    const headers = { ...req.headers };
    for (const name of [...HOP_BY_HOP, ...IDENTITY_HEADERS, "x-service-token"]) delete headers[name];
    headers.host = `127.0.0.1:${to.port}`;
    for (const [name, value] of Object.entries(identityFor(req.headers.cookie, secret))) headers[name.toLowerCase()] = value;
    // The same identity, signed, for a module that checks instead of trusting X-Role.
    const caller = verify(cookieValue(req.headers.cookie), secret);
    if (caller) headers["x-identity"] = signIdentity(caller, idSecret);
    if (to.mod === "audit" && auditToken) {
      const who = verify(cookieValue(req.headers.cookie), secret);
      if (who && who.role !== "student") headers["x-service-token"] = auditToken;
    }
    // A body that arrived chunked goes on chunked.
    if (req.headers["transfer-encoding"]) headers["transfer-encoding"] = "chunked";

    const out = httpRequest({ host: "127.0.0.1", port: to.port, method: req.method, path: to.path, headers }, (back) => {
      res.writeHead(back.statusCode ?? 502, back.headers);
      res.flushHeaders();
      back.pipe(res);
      back.on("error", () => res.destroy());
    });
    out.on("error", () => {
      if (res.headersSent) res.destroy();
      else {
        // Unreachable is "try again", not a fault in this server: 503, so monitoring can tell.
        res.setHeader("Retry-After", "5");
        sendJson(res, 503, { detail: `The ${to.mod} service is not answering.` });
      }
    });
    // The browser went away: stop asking the backend.
    res.on("close", () => out.destroy());
    req.pipe(out);
  }

  const compressed = compressor();

  function serveFile(req: IncomingMessage, res: ServerResponse, urlPath: string): void {
    if (req.method !== "GET" && req.method !== "HEAD") return sendJson(res, 405, { detail: "Method not allowed." });
    let path: string;
    try {
      path = decodeURIComponent(urlPath);
    } catch {
      return sendJson(res, 400, { detail: "Malformed path." });
    }
    const parts = path.split(/[/\\]/);
    // No dotfiles, which also means no "..".
    if (path.includes("\0") || parts.some((p) => p.startsWith("."))) return sendJson(res, 404, { detail: "Not found." });
    let file = resolve(dist, `.${path}`);
    if (file !== dist && !file.startsWith(dist + sep)) return sendJson(res, 404, { detail: "Not found." });

    let stat = statSync(file, { throwIfNoEntry: false });
    if (!stat?.isFile()) {
      const earlier = earlierAsset(dist, path);
      // A screen's URL is the app; a missing file is missing.
      if (!earlier && extname(path)) return sendJson(res, 404, { detail: "Not found." });
      file = earlier ?? resolve(dist, "index.html");
      stat = statSync(file);
    }
    const ext = extname(file).toLowerCase();
    const headers: Record<string, string | number> = {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Content-Length": stat.size,
      "Content-Security-Policy": policy,
      "Referrer-Policy": "same-origin",
      // Vite names everything under assets/ by its content.
      "Cache-Control": basename(dirname(file)) === "assets" ? "public, max-age=31536000, immutable" : "no-cache",
    };
    const shrinks = SHRINKS.has(ext) && stat.size > 1024;
    if (shrinks) headers["Vary"] = "Accept-Encoding";
    const plain = () => {
      res.writeHead(200, headers);
      if (req.method === "HEAD") return void res.end();
      createReadStream(file).on("error", () => res.destroy()).pipe(res);
    };
    const encoding = shrinks ? encodingFor(req.headers["accept-encoding"]) : null;
    if (!encoding) return plain();
    compressed(file, `${stat.mtimeMs}-${stat.size}`, encoding).then(
      (body) => {
        if (res.destroyed) return;
        res.writeHead(200, { ...headers, "Content-Encoding": encoding, "Content-Length": body.length });
        res.end(req.method === "HEAD" ? undefined : body);
      },
      () => (res.destroyed ? undefined : plain()),
    );
  }

  return createServer((req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Permissions-Policy", permissions);
    // Only when the proxy in front says the browser came over HTTPS.
    if (req.headers["x-forwarded-proto"] === "https") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    const url = req.url ?? "/";
    const path = url.split("?")[0]!;
    if (options.log && /^\/(auth|v1|sys)(\/|$)/.test(path)) {
      const started = process.hrtime.bigint();
      // No query string, cookie or identity: a path and what happened to it.
      res.on("close", () =>
        options.log!({
          t: new Date().toISOString(),
          method: req.method,
          path,
          status: res.statusCode,
          ms: Number((process.hrtime.bigint() - started) / 1_000_000n),
          mod: (res as ServerResponse & { mod?: string }).mod ?? null,
        }),
      );
    }
    const fail = (error: unknown) => {
      console.error(`[shell] ${req.method} ${path}:`, error);
      if (res.headersSent) res.destroy();
      else sendJson(res, 500, { detail: "Something went wrong." });
    };
    try {
      if (path.startsWith("/auth/")) return void auth(req, res).catch(fail);
      if (/^\/(v1|sys)(\/|$)/.test(path)) {
        // Before routing, so a stranger learns nothing about what is there.
        const who = verify(cookieValue(req.headers.cookie), secret);
        if (!who) return sendJson(res, 401, { detail: "Sign in first." });
        if (isActivity(path)) {
          const answer = activityAnswer(activity, who, req.method ?? "GET", path, registered);
          return sendJson(res, answer.status, answer.body);
        }
        activity.note(who, path, req.headers.referer);
        if (isProblemReports(path)) return void problemReports(req, res).catch(fail);
        const to = target(routes, url, req.headers.referer);
        if (to) (res as ServerResponse & { mod?: string }).mod = to.mod;
        const onward = () => (to && allowed(to) ? proxy(req, res, to) : sendJson(res, 404, { detail: "No service answers this path." }));
        if (!isTeamNews(who, path)) return onward();
        return void news(who, req.method ?? "GET", url)
          .then((answer) => (answer ? sendJson(res, answer.status, answer.body) : onward()))
          .catch(fail);
      }
      serveFile(req, res, path);
    } catch (error) {
      fail(error);
    }
  });
}
