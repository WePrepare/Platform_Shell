# Guard the production shell

## Intent
The platform will run on one hosted server. Students reach only the production shell
(`npm start`); every module listens on that machine alone. Nobody outside the college should be
able to use a module, and nobody should be able to act as someone else.

## What is already true
`server/prod.ts` removes the identity headers a browser sends and sets them from the signed
sign-in cookie (`HttpOnly`, `Secure`, `SameSite=Strict`). Modules can keep trusting those headers.

## Goals
1. **Sign-in required.** The production server answers `/v1/*` and `/sys/*` with
   `401 {"detail": "Sign in first."}` when there is no valid session. Nothing is forwarded.
   `/auth/*` and the app's static files stay open.
2. **Only listed email domains sign in.** New setting `AUTH_DOMAINS`, comma-separated
   (`college.edu,students.college.edu`). Domains match exactly, ignoring case. Addresses in
   `AUTH_STAFF` are always allowed. A refused address gets a plain message and no code is made.
3. **Strip `x-candidate-scope`** with the other identity headers. `ai_core` reads it.
4. **Live_Coding's compose file** publishes `127.0.0.1:8000:8000`, not `8000:8000`.
5. **Open module ports are reported.** At start-up the server tries each module port in its
   routing table on the machine's non-loopback addresses and prints a warning naming any that
   answer.

## My calls (change any of these)
- `npm start` refuses to start when `AUTH_DOMAINS` is unset. `AUTH_DOMAINS=*` allows any address.
  A forgotten setting then fails loudly instead of letting everyone in.
- The dev server is unchanged: demo mode stays open, and its email mode applies `AUTH_DOMAINS`
  only when it is set.
- The port check warns; it does not stop the server. It sees only the table's ports, and only
  modules already running when the shell starts.
- A session issued before a domain was removed stays valid until it expires (12 hours).

## Non-goals
- Proving to each module that a request came from the shell (`ai_core` and module pins unchanged).
- Sending sign-in codes by email. Codes still go to the console, so **students cannot sign in on a
  hosted server until a mail transport exists**.
- Group Discussion, which is a separate web app with its own sign-in. Leave it off the server
  until it is reviewed.
- Connecting a GitHub account on the production server. It does not work today: GitHub's return
  visit carries no `SameSite=Strict` cookie, so M03 answers 401. This change leaves that as it is.
- The module-level audit items (GitHub_Analyzer local paths and git credentials, resume parsing
  limits). Hosting makes them matter more; they are separate work.

## Approaches considered
- **A. Guard the shell** (chosen): sign-in required, domain list, loopback ports. Two repos.
- **B. Ports only:** fix the compose port and add the check. Strangers could still use the
  modules and the model quota.
- **C. Per-request proof to every module:** protects even a leaked port, at the cost of changing
  `ai_core` and about 15 module repos. Not needed for one server.

## Done when
- Tests show: no session gives 401 on `/v1` and `/sys` and nothing reaches the module; a session
  still works; a listed domain and a staff address can get a code; another domain cannot;
  `x-candidate-scope` never reaches a module.
- `npm test` and `npm run typecheck` pass, and the README documents `AUTH_DOMAINS`.

## Left to the builder
Where the checks sit in `server/`, the exact refusal wording, and how the port check is tested.
