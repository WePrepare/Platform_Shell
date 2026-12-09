# Integration plan: M17, M18, M10 and M22 into the site

Written 2026-11-16 from a read of this repo's README, `vite.config.ts` and `module.json`. Nothing was changed in any
module repo. Items marked **your call** are decisions the team owns; items marked **unverified** have not been run.

The site is `Platform_Shell`: one origin that mounts each module's `src/routes.tsx` as source and proxies
`/v1/<noun>` to the module that owns that noun.

## What the shell needs from every module

| Shell piece | What a new module must add |
|---|---|
| `API` port table (`vite.config.ts`) | M17 `8117`, M18 `8118`, M10 `8110` |
| `OWNER` noun table | `coach` -> m17, `integrity` -> m18, `oa` -> m10. All three are free today. The shell 404s loudly on an unknown noun. |
| `MODULE_SRC` alias | `@ai/m17` and `@ai/m10`. M18 has no UI yet. |
| `src/theme.css` `@source` line | One per mounted UI module. The shell refuses to start without it. |
| `SCREEN_OWNER` | Every module serves `/v1/deps`, so `coach` -> m17 and `oa` -> m10 are needed or screens get M13's answer. |
| `main.tsx` | Mount `m17Routes` at `/coach` and M10's routes at `/oa`. |
| `module.json` `depends_on` | One entry each, with an `on_missing` sentence a student can act on. |

## Phase 0: align the platform (before any wiring)

- **Core version drift.** This repo pins `Platform_Core v0.12.0`, M17 pins `v0.43.1`, and the local checkout used for
  testing was `v0.43.0+1`. Pick one tag and bump the shell, or mounted modules will disagree on `ai_core` behaviour.
  Not checked: what changed between those versions.
- **One service secret** for service-to-service calls (`X-Service-Secret`), and real sign-in in place of the dev
  `X-Role` and `X-Candidate-Id` headers.
- **Gateway.** The shell's proxy is a dev stand-in for a `:8000` gateway that does not exist yet. A deployed site needs
  one: **your call**.

## Phase 1: M17 Communication Coach

The most ready: backend, frontend and `m17Routes` all exist.

1. Add M17 to the shell's tables, theme, routes and `depends_on` as above, then run `start.bat check`.
2. Apply the senders in M17's `patches/` to M06 and M20 so each closed spoken turn is posted to
   `POST /v1/coach/turns`. Run both full test suites with the patches applied (**unverified**).
3. Run once against a real M11 and M13, a real browser with a microphone, and a real model for feedback
   (**unverified**: none of these has been run).
4. Ask M14 to send the `floor: {cut_ins: [{at_ms, recovered}]}` block on turns (the field shape is a proposal).
5. **Your calls:** audio retention and consent, the owner (E1 or E2/E3), and whether to connect M04/M16 (deliberately
   off today).

## Phase 2: M18 Integrity

The backend is built; the product is not.

1. Shell tables: port `8118` and the `integrity` noun.
2. **The mode must reach it.** M06 passes `practice`, `self_assessed` or `proctored` when it opens a session. Practice
   sends nothing at all.
3. **Senders:**
   - M06 sends probe ladders and answer start-delays (`/answers`).
   - M07 sends pastes.
   - M06, once it has M05's model answers, sends `/duplicates` references.
   - A browser collector sends tab blur and focus (belongs in `@ai/core`).
4. **UIs not built:** the consent screen, the student's own record, the appeals form, and an admin reviewer queue.
   Without the queue, appeals can be filed but never decided.
5. **Your calls:** who may review (spec section 15.5), and the legal and consent wording for proctored mode.

## Phase 3: M10 Aptitude / OA Engine

The least built: only pure logic and verbal content exist.

1. **Build:** a FastAPI app on `/v1/oa` per plan section 7, a database, the section runner, an attempt-state endpoint
   for reconnect, and a runner UI (the largest piece).
2. **Content gate:** the 134 verbal keys are drafts; nothing is servable until a person verifies them in
   `data/verbal/REVIEW_verbal_keys.xlsx`. Quant, logical and data-interpretation content is not started, and most verbal
   modules are not imported yet.
3. **Wire-ups:** M05 for the question bank, M04 for Skill Graph writes, M15 for company patterns.
4. **Your calls:** the workbook's reuse rights, and the disconnect policy (plan section 15).
5. **Fix the plan:** section 6.7 says a blind guess at +1/-0.25 with four options has EV -0.0625; the arithmetic is
   +0.0625 (break-even is -1/3).

## Phase 4: M22 Immersiveness

No backend, and it cannot be mounted on its own.

1. Move the sensor, estimator and bus into `@ai/core` under `presence/`, and add `lookAt`, `nod`, `attentive` and `depth`
   props to `TalkingHead`.
2. M06's room calls the director every frame with the room state; M11's `useTurnTaking` supplies `studentSpeaking`.
3. M06 acts on the pressure cues and the "Ease off" control; the consent card is needed.
4. Nothing flows to M18 (a test enforces this).
5. **Needs real people:** the 85% gaze-region accuracy target is unmeasured on real webcams.

## Suggested order

M17, then M18's collectors and review UIs, then M10's engine, with M22 last because it depends on `@ai/core` and M06
changes. Reviewing M10's keys can happen in parallel at any point.

## Risks

- **Version drift** between Core tags (check first).
- **Unverified keys** are the largest content risk: a wrong key teaches a wrong method.
- **Real-world measures** (microphone, webcam, live M13 and M11) are untested everywhere.
