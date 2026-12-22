# Guard the Production Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the one hosted server, only signed-in people from listed email domains can reach a module, and the module ports are not published to the network.

**Architecture:** Two checks go in the shell's `server/` code, which is the only door a browser uses: a valid session before anything is proxied, and a domain check before a sign-in code is made. A small start-up probe warns about module ports that answer on the network, and Live_Coding stops publishing its port there. Modules and `ai_core` do not change.

**Tech Stack:** Node 22.6+ (`--experimental-strip-types`, CI runs 24), `node:http`/`node:net`/`node:os`, no new dependencies. Tests are plain scripts with a `check(name, got, want)` helper. Task 4: Docker Compose, pytest.

**Spec:** `docs/superpowers/specs/2026-12-09-guard-production-shell-design.md`

## Global Constraints

- No session on `/v1/*` or `/sys/*` (production server): `401 {"detail": "Sign in first."}`, nothing forwarded. `/auth/*` and static files stay open.
- `AUTH_DOMAINS` is comma-separated; domains match exactly, ignoring case. `AUTH_STAFF` addresses are always allowed. A refused address gets a plain message and no code is made.
- `npm start` refuses to start when `AUTH_DOMAINS` is unset. `AUTH_DOMAINS=*` allows any address.
- Dev server: demo mode stays open; email mode applies `AUTH_DOMAINS` only when it is set.
- The port check warns and never stops or delays the server.
- Non-goals: `ai_core` and module pins, mail delivery, Group Discussion, GitHub connect on production, module-level audit items.
- Shell work happens in `C:\Desktop\Final_Year\Platform_Shell_guard` (branch `feat/guard-production-door`). Leave the `Platform_Shell` checkout alone.
- Commit messages carry no attribution lines. Do not push or open a PR without asking.
- `tsconfig.json` includes only `src`, so `npm run typecheck` does not check `server/`; the tests are what cover it.

## Review Focus

1. A stale or forged session (expired after 12 hours, or signed with another secret) should get 401, like no session at all. Test in Task 1.
2. Look-alike addresses (`@college.edu.evil.com`, `@evilcollege.edu`, `@sub.college.edu`) should get no code. Test in Task 2.
3. A badly typed `AUTH_DOMAINS` (`*.college.edu`, only commas) should stop `npm start` with a message, not lock every student out. `@College.edu` with spaces should just work. Test in Task 2.
4. A path or upgrade request shaped to slip past the check (`//v1/…`, `/V1/…`, `/%76%31/…`, a WebSocket handshake) should never reach a module. Test in Task 1.
5. An address that silently drops packets should not hang the port check. Test in Task 3.

---

### Task 1: Sign-in required, and strip `x-candidate-scope`

**Files:**
- Modify: `server/auth.ts` (`IDENTITY_HEADERS`), `server/prod.ts` (request handler, header comment)
- Test: `tests/prod.test.ts`

**Interfaces:**
- Consumes: `verify(token, secret)`, `cookieValue(header)` from `server/auth.ts`
- Produces: `IDENTITY_HEADERS` includes `"x-candidate-scope"` (the dev server's email mode uses the same list)

No browser code sends `x-candidate-scope`; only one module sends it to another, which does not pass through the shell.

- [ ] **Step 1: Install dependencies and confirm the baseline**

Run: `npm ci` then `npm test`
Expected: no `FAIL` lines, exit 0.

- [ ] **Step 2: Write the failing tests in `tests/prod.test.ts`**

Count what reaches a stand-in: add `let reached = 0;` and `reached++` first thing in the `backend()` request handler. Add `"X-Candidate-Scope": "someone-else"` to `forged` and `"x-candidate-scope"` to the end of `identity()`'s list.

New block, after `forged` and `identity` are defined and before the existing proxy checks (add `import { identityOf, sign } from "../server/auth.ts";`):

```ts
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
```

Update the existing proxy checks, which call without a session today:
- Send `{ Cookie: student }` on the `resumes`, coding-profiles, coding, `POST /v1/jds`, "nobody's" loop, `health`, both `deps`, `/v1/bank/health` and `/sys/m01/stream` requests.
- `resumes` sends `{ ...forged, Cookie: student }`. It and `health` now expect identity `["student", subject, null, null, null, null]`; drop the separate `mine` request.
- "nor a stranger with a guess" expects status `401`.

- [ ] **Step 3: Run and see it fail**

Run: `node --experimental-strip-types --no-warnings tests/prod.test.ts`
Expected: `FAIL` on the 401 checks and on `x-candidate-scope`.

- [ ] **Step 4: Implement**

Add `"x-candidate-scope"` to `IDENTITY_HEADERS`. In `createShell`'s request handler, inside the `/v1`/`/sys` branch and before `target()` (so unknown paths do not reveal the routing table), answer 401 `{ detail: "Sign in first." }` unless `verify(cookieValue(req.headers.cookie), secret)` returns an identity. Add sign-in to the list of differences from the dev server in the file's header comment.

- [ ] **Step 5: Run and see it pass**

Run: `npm test`
Expected: no `FAIL` lines, exit 0.

- [ ] **Step 6: Commit**

```bash
git add server/auth.ts server/prod.ts tests/prod.test.ts
git commit -m "feat: require sign-in before the production server proxies anything"
```

---

### Task 2: Only listed email domains get a code

**Files:**
- Modify: `server/auth.ts`, `server/door.ts`, `server/prod.ts` (`ShellOptions`), `server/serve.ts`, `vite.config.ts` (the `signInRoutes` call), `README.md`
- Test: `tests/auth.test.ts`, `tests/prod.test.ts`, `tests/serve.test.ts`

**Interfaces:**
- Consumes: `normaliseEmail`, `looksLikeEmail`, `staffList` from `server/auth.ts`
- Produces, in `server/auth.ts`:
  - `type Domains = "*" | ReadonlySet<string> | null` (`null` means nothing was set)
  - `domainList(raw: string | undefined): Domains` throws `Error` on an entry that is not a domain
  - `mayAskForCode(email: string, domains: Domains, staff: Map<string, Role>): boolean`
- `DoorOptions` and `ShellOptions` each gain `domains: string | undefined` (the raw setting)

- [ ] **Step 1: Write the failing tests**

`tests/auth.test.ts` (import `domainList`, `mayAskForCode`):

```ts
const domains = domainList(" College.edu , @students.college.edu,, ");
check("domains are tidied", [...(domains as Set<string>)], ["college.edu", "students.college.edu"]);
check("unset is nothing", [domainList(undefined), domainList("  "), domainList(",")], [null, null, null]);
check("star is anyone", domainList("college.edu,*"), "*");
for (const bad of ["*.college.edu", "college", "college.edu students.college.edu", "a@college.edu"]) {
  let threw = false;
  try { domainList(bad); } catch { threw = true; }
  check(`not a domain: ${bad}`, threw, true);
}
const none = new Map();
check("listed, whatever the case", mayAskForCode(" Riya@College.EDU ", domains, none), true);
for (const email of ["a@gmail.com", "a@college.edu.evil.com", "a@evilcollege.edu", "a@sub.college.edu"]) {
  check(`not listed: ${email}`, mayAskForCode(email, domains, none), false);
}
check("staff from anywhere", mayAskForCode("TPO@amrita.edu", domains, staff), true);
check("no list, no limit", [mayAskForCode("a@gmail.com", null, none), mayAskForCode("a@gmail.com", "*", none)], [true, true]);
```

`tests/prod.test.ts`: pass `domains: "x.edu"` to `createShell` (the staff address `ops@college.edu` is then outside the list, so the existing staff sign-in proves staff are allowed). In the door section:

```ts
const refused = await post("/auth/code", { email: "someone@gmail.com" });
check("another domain gets no code", [refused.status, refused.json?.detail, sent["someone@gmail.com"] ?? null],
  [403, "Sign in with your college email address.", null]);
```

The existing huge-body check keeps expecting 422: the oversized body is discarded, so there is no address to refuse.

`tests/serve.test.ts`: add `AUTH_DOMAINS: ""` beside `AUTH_SECRET: ""` in `start`, add `AUTH_DOMAINS: "college.edu"` to the `up` start, and after the routing tables are written:

```ts
for (const [name, value] of [["unset", ""], ["badly typed", "*.college.edu"]] as const) {
  const closed = await start({ SHELL_DIST: dist, PORT: "0", AUTH_DOMAINS: value });
  check(`AUTH_DOMAINS ${name}: it will not start`, [closed.code, closed.output().includes("AUTH_DOMAINS")], [1, true]);
  closed.stop();
}
```

- [ ] **Step 2: Run and see them fail**

Run: `npm test`
Expected: fails at `tests/auth.test.ts` (no export `domainList`).

- [ ] **Step 3: Implement**

- `server/auth.ts`: the two functions. `domainList` splits on commas, trims, drops empties, lowercases, removes one leading `@`; any `*` entry gives `"*"`; otherwise each entry must match `^[a-z0-9-]+(\.[a-z0-9-]+)+$`. `mayAskForCode` compares the part after `@` with the set.
- `server/door.ts`: parse once, and only when `mode === "email"`. In `POST /auth/code`, before `codes.issue`: an address that `looksLikeEmail` and may not ask gets `403 {"detail": "Sign in with your college email address."}`. Anything else goes on to `issue`, which still answers 422 for a non-address. The sign-in page already shows `detail`.
- `server/prod.ts`: carry `domains` from `ShellOptions` to `signInRoutes`.
- `server/serve.ts`: before creating the server, call `domainList(env.AUTH_DOMAINS)`; if it throws or returns `null`, `console.error` a message that names `AUTH_DOMAINS`, gives `AUTH_DOMAINS=college.edu` as an example and `*` for any, and `process.exit(1)`. Add it to the header comment's variable list.
- `vite.config.ts`: `domains: process.env.AUTH_DOMAINS`.

- [ ] **Step 4: Run and see them pass**

Run: `npm test` then `npm run typecheck`
Expected: both exit 0, no `FAIL` lines. If typecheck fails on files this task did not touch (sibling module repos), check that it failed the same way before this task and report it.

- [ ] **Step 5: Document in `README.md`**

- Sign-in table: a row for `AUTH_DOMAINS` (email domains that may sign in, exact match; staff always may; `*` for any).
- Replace "Anyone else who proves an email is a student" with wording that says anyone else at a listed domain is a student.
- Production section: `npm start` needs `AUTH_DOMAINS`; add "`/v1` and `/sys` answer 401 without a session" to the list of differences from the dev server.

- [ ] **Step 6: Commit**

```bash
git add server tests vite.config.ts README.md
git commit -m "feat: limit sign-in to AUTH_DOMAINS"
```

---

### Task 3: Warn about module ports open to the network

**Files:**
- Create: `server/exposure.ts`, `tests/exposure.test.ts`
- Modify: `server/serve.ts`, `package.json` (`test` script), `README.md`
- Test: `tests/exposure.test.ts`, `tests/serve.test.ts`

**Interfaces:**
- Consumes: `Routes["api"]` (`Record<string, number>`) from `server/prod.ts`
- Produces, in `server/exposure.ts`:
  - `externalAddresses(interfaces = networkInterfaces()): string[]` gives non-internal addresses, without IPv6 link-local (`fe80:`)
  - `openPorts(api: Record<string, number>, addresses: string[], timeoutMs = 500): Promise<{ mod: string; port: number; address: string }[]>` gives one entry per module that accepts a TCP connection on any of the addresses

- [ ] **Step 1: Write the failing test `tests/exposure.test.ts`**

Same `check` helper as the other tests.

```ts
const nic = (address: string, internal: boolean) => ({ address, internal }) as never;
check("only addresses others can reach",
  externalAddresses({ lo: [nic("127.0.0.1", true), nic("::1", true)], eth: [nic("10.0.0.5", false), nic("fe80::1", false), nic("2001:db8::5", false)] }),
  ["10.0.0.5", "2001:db8::5"]);

// `open` listens on 127.0.0.1; `closed` is a port that was listened on and closed.
check("an answering port is named, a closed one is not",
  await openPorts({ m01: open, m02: closed }, ["127.0.0.1"]), [{ mod: "m01", port: open, address: "127.0.0.1" }]);
check("once per module", (await openPorts({ m01: open }, ["127.0.0.1", "127.0.0.1"])).length, 1);

const started = Date.now();
// 192.0.2.1 is reserved for documentation: nothing answers.
check("a silent address finds nothing", await openPorts({ m01: open }, ["192.0.2.1"], 200), []);
check("and does not hang", Date.now() - started < 2000, true);
```

Add `tests/exposure.test.ts` to the `test` script in `package.json`, before `tests/serve.test.ts`.

In `tests/serve.test.ts`, check the wiring: listen on `0.0.0.0` with a throwaway server, put its port in `.routes.json` as `api.m01`, start with `AUTH_DOMAINS: "college.edu"`, wait up to 3 s for `WARNING: m01` in `output()`, and expect it. When `externalAddresses()` is empty, print `SKIP` instead.

- [ ] **Step 2: Run and see it fail**

Run: `node --experimental-strip-types --no-warnings tests/exposure.test.ts`
Expected: fails, `server/exposure.ts` not found.

- [ ] **Step 3: Implement**

`server/exposure.ts` with the two functions (`net.connect` with a timeout, every socket destroyed). In `server/serve.ts`, inside the `listen` callback and without awaiting it, print one line per entry:

`[shell] WARNING: <mod> (port <port>) answers on <address>: anyone who can reach it skips sign-in. Bind it to 127.0.0.1.`

In the README's "Keep every backend bound to 127.0.0.1" paragraph, add that `npm start` warns about ports that answer on the network, and only for modules already running.

- [ ] **Step 4: Run and see it pass**

Run: `npm test`
Expected: exit 0, no `FAIL` lines.

- [ ] **Step 5: Commit**

```bash
git add server/exposure.ts server/serve.ts tests/exposure.test.ts tests/serve.test.ts package.json README.md
git commit -m "feat: warn when a module port answers on the network"
```

---

### Task 4: Live_Coding publishes its port on loopback only

A different repo, so it gets its own worktree and branch.

**Files:**
- Modify: `docker-compose.yml`
- Create: `backend/tests/test_compose.py`

**Interfaces:** none shared with Tasks 1-3.

- [ ] **Step 1: Make the worktree**

Run from `C:\Desktop\Final_Year\Live_Coding`:

```bash
git fetch origin
git worktree add ../Live_Coding_loopback -b fix/publish-on-loopback origin/main
```

- [ ] **Step 2: Write the failing test `backend/tests/test_compose.py`**

```python
import re
from pathlib import Path

COMPOSE = (Path(__file__).resolve().parents[2] / "docker-compose.yml").read_text(encoding="utf-8")


def test_the_app_port_is_published_on_loopback_only():
    assert '"127.0.0.1:8000:8000"' in COMPOSE
    assert not re.findall(r'^\s*-\s*"?\d+:\d+"?\s*$', COMPOSE, re.M)
```

- [ ] **Step 3: Run and see it fail**

Run from `backend/`, in an environment with `backend/requirements.txt` installed (the test setup imports the app): `python -m pytest tests/test_compose.py -q`
Expected: 1 failed.

- [ ] **Step 4: Change the published port to `"127.0.0.1:8000:8000"`**

- [ ] **Step 5: Run the full suite**

Run: `python -m pytest -q`
Expected: no failures (Docker tests skip without the image).

- [ ] **Step 6: Commit**

```bash
git add docker-compose.yml backend/tests/test_compose.py
git commit -m "fix: publish the app on this machine only"
```
