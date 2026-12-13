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
```

## How it works

It is not a re-implementation and not a portal of iframes. Each module exports a route tree from its own `src/routes.tsx`, and that exact tree is mounted here. Modules are aliased as source, so an edit in a module's own repo is live here on the next save.

Three things make one origin work:

1. **The `/v1` nouns are disjoint**, so a proxy table in `vite.config.ts` routes by noun. A new top-level noun goes there, or the shell 404s loudly instead of proxying to the wrong service.
2. **One React.** `resolve.dedupe` forces a single instance. Without it every hook throws `Invalid hook call`.
3. **One token set.** Module `theme.css` files redefine the same tokens and the last one loaded wins globally, so the shell imports none of them and owns `src/theme.css`. A module looks slightly different here than standalone, and identical to its siblings.

### Route collisions

Module route trees are flat and absolute, so they mount flat. Two collisions are handled:

| Collision | Resolution |
|---|---|
| M01 and M02 both claim the index route | The shell owns `/`. Their entry screens mount at `/resume` and `/jd` |
| All four claim `/deps` | Only M13's mounts. The shell's `/system` page reads all seven modules at once |

## Routes

| Path | Module | Notes |
|---|---|---|
| `/` | shell | The journey: eight stages, four openable |
| `/resume`, `/resumes/:id` | M01 | |
| `/jd`, `/jds/:id` | M02 | |
| `/score`, `/turns/:id`, `/rubrics`, `/calibration`, `/disputes`, `/raters`, `/outbox` | M13 | Mounted whole |
| `/companies`, `/companies/:id/*` | M15 | Mounted whole |
| `/system` | shell | Every module's dependencies, live |
| `/m03`, `/m06`, `/m07` ... | | Named placeholders, not dead links |

M04 and M05 have no UI. They are real services the shell can reach, and their stages say so instead of linking nowhere.
