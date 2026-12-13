# Platform Shell

One web app, on one origin, with every built module UI mounted. A student never hops between ports.

## Run

```bat
start.bat
```

This starts every module beside this repo, then opens the HOME tab. Open the last tab, titled HOME, and click its link: http://localhost:5173. Running `start.bat` again brings the card back without starting a second shell.

| Command | Effect |
|---|---|
| `start.bat shell` | The HOME tab only (modules already running) |
| `start.bat check` | Reports what is on disk and listening, launches nothing |

Run `npm install` once, here. The modules keep their own dependencies.

## Prerequisites

The module repos and `Platform_Core` must sit beside this one, and each folder name must equal the repository name in its `module.json`. A mismatch is why a running module has been silently skipped before.

```
projects/
  Platform_Shell/          this repo
  Platform_Core/
  Memory/                  M04
  Question_Intelligence/   M05
  Evaluation_Engine/       M13
  resume-ingestion/        M01
  jd-parser-coverage/      M02
  Company_Guider/          M15
  GD_Arena/                M14 (optional: /gd says it is not open without it)
```

An external `Rovix/` checkout (M21, not part of this project) is also required, because every page mounts it. Run `npm install` in `Rovix/Frontend`.

## How it works

It is not a re-implementation and not a portal of iframes. Each module exports a route tree from its own `src/routes.tsx`, and that exact tree is mounted here. Modules are aliased as source, so an edit in a module's own repo is live here on the next save.

Three things make one origin work:

1. **The `/v1` nouns are disjoint**, so a proxy table in `vite.config.ts` routes by noun. A new top-level noun goes there, or the shell 404s loudly instead of proxying to the wrong service.
2. **One React.** `resolve.dedupe` forces a single instance. Without it every hook throws `Invalid hook call`.
3. **One token set.** Module `theme.css` files redefine the same tokens and the last one loaded wins globally, so the shell imports none of them and owns `src/theme.css`. A module looks slightly different here than standalone, and identical to its siblings.

Two route collisions are handled. M01 and M02 both claim the index route, so the shell owns `/` and mounts their entry screens at `/resume` and `/jd`. All four modules claim `/deps`, so only M13's mounts, and the shell's `/system` page reads all seven modules at once.

## Sign-in

By default (`AUTH_MODE=demo`) sign-in is just an email with nothing behind it, and every module believes the browser's `X-Role` and `X-Candidate-Id` headers. That is fine for a laptop demo, but anyone who types another student's email sees their interviews, answers and skill graph.

`AUTH_MODE=email` closes that at the one door a browser comes through (`server/auth.ts`). Every backend listens on 127.0.0.1, so the shell's proxy is the only way in.

- Sign-in emails a six-digit code (ten minutes, five tries, one request per 30 s). The right code sets a signed, HttpOnly session cookie (12 hours).
- Every proxied request and WebSocket has its incoming identity headers removed and the cookie's identity put in their place. No cookie means no identity.
- Staff come only from `AUTH_STAFF`, for example `tpo@college.edu:placement_officer,ops@college.edu:admin`.
- Anyone else who proves an email at a listed domain is a student, with the same id the open sign-in gives them, so their history carries over.

| Variable | What it does |
|---|---|
| `AUTH_MODE` | `email` turns the door on. Anything else is the open demo sign-in |
| `AUTH_STAFF` | `email:role` pairs (`placement_officer`, `reviewer`, `admin`) |
| `AUTH_DOMAINS` | Email domains that may ask for a code, matched whole (`college.edu,students.college.edu`). Staff always may, `*` allows any. Unset, the dev server allows any |
| `AUTH_SECRET` | Signs the cookie. If unset, a new one is made each start and everyone signs in again |

Before a real pilot, wire a mail transport into `deliverToOutbox` (the college SMTP, or SSO). Until then codes go to the server console and `.run/auth_outbox.log`. Serve over https, and keep every backend bound to 127.0.0.1, since a module port exposed on the network is a door around this one.

## Production

The dev server is for development. A deployment runs the build:

```bat
npm run build
npm start
```

`npm start` (`server/serve.ts`, Node 22.6+) serves `dist/`, answers `/auth/*` and proxies `/v1` and `/sys` by the same tables as `vite.config.ts`. The build writes them to `dist/.routes.json`, so rebuild after changing them. It differs from the dev server in that:

- sign-in is always by emailed code, whatever `AUTH_MODE` says
- it will not start without `AUTH_DOMAINS`
- `/v1` and `/sys` answer 401 without a session
- the session cookie is `Secure`, so put TLS in front (plain http works only on localhost)
- the audit service token is added only for a signed-in member of staff
- the page carries a Content-Security-Policy, so a new outside script, font or frame must be added in `server/prod.ts`

| Variable | Default |
|---|---|
| `PORT` | 4173 |
| `SHELL_HOST` | `127.0.0.1` |
| `SHELL_DIST` | `dist` |
| `AUTH_DOMAINS` | required |
| `AUTH_SECRET`, `AUTH_STAFF`, `AUDIT_SERVICE_TOKEN` | as above |
| `VITE_GD_WEB_URL` | Build time: where `/gd` frames Group Discussion from |

## Routes

| Path | Module | Notes |
|---|---|---|
| `/` | shell | The journey: eight stages, four openable |
| `/resume`, `/resumes/:id` | M01 | |
| `/jd`, `/jds/:id` | M02 | |
| `/score`, `/turns/:id`, `/rubrics`, `/calibration`, `/disputes`, `/raters`, `/outbox` | M13 | Mounted whole |
| `/companies`, `/companies/:id/*` | M15 | Mounted whole |
| `/gd` | M14 | Framed from GD's own web app (:5214), a Next.js app with its own backend |
| `/system` | shell | Every module's dependencies, live |
| `/m03`, `/m06`, `/m07` ... | | Named placeholders, not dead links |

M04 and M05 have no UI. They are real services the shell can reach, and their stages say so instead of linking nowhere.
