/**
 * "Delete everything" reaches the module that holds each part (2026-12-10).
 *
 * Settings asked M04 alone, and every answer, mark and resume stayed where it was. `lib/erase.ts`
 * now asks each module, and the proxy sends `/v1/<noun>` to whichever module owns the noun
 * (vite.config.ts OWNER). This pins that every erase path goes to the module it names, so a noun
 * moving to another module cannot quietly send a student's erase to the wrong backend.
 * Read from the source files, as the proxy test does.
 *
 *   npm test
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { firstMatch, proxyRoute } from "../src/lib/proxyRoute.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const config = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");
const start = config.indexOf("const OWNER");
const table = config.slice(start, config.indexOf("};", start));
const owner = Object.fromEntries(
  [...table.matchAll(/^\s*"?([a-z-]+)"?:\s*"(m\d\d)"/gm)].map((m) => [m[1], m[2]] as const),
);
const nouns = Object.keys(owner);
const keys = nouns.map(proxyRoute);

const erase = readFileSync(new URL("../src/lib/erase.ts", import.meta.url), "utf8");
const parts = [...erase.matchAll(/module: "(M\d\d)",[^}]*?path: \(id\) => `([^`]+)`/gs)].map((m) => ({
  module: m[1]!.toLowerCase(),
  path: m[2]!.replace("${id}", "00000000-0000-4000-8000-000000000001"),
}));

check("every part was read", parts.length, (erase.match(/module: "M\d\d"/g) ?? []).length);
// 2026-12-26: the reports a student sent from Help are this app's own, so no module is asked for them.
check("the problems they reported are erased too", erase.includes("path: (id) => `/v1/problem-reports/candidate/${id}`"), true);
check("and no module owns that word", nouns.includes("problem-reports"), false);
check("so is when they used the app", erase.includes("path: (id) => `/v1/activity/candidate/${id}`"), true);
check("and no module owns that one either", nouns.includes("activity"), false);

/*
 * Every module checked out beside the shell that defines an erase route (FastAPI `tags=["rights"]`)
 * must be asked. A module that keeps a student's rows and is missing here is a deletion the page
 * never requests and never lists (2026-12-20: M09's route existed and was not asked; the count of
 * parts was pinned at 11, so nothing noticed). Siblings that are not checked out are not checked.
 */
const root = fileURLToPath(new URL("../../", import.meta.url));
const SKIP = new Set([".venv", "venv", "node_modules", "__pycache__", "tests", ".git", "dist"]);
const pyFiles = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) pyFiles(path, out);
    else if (name.endsWith(".py")) out.push(path);
  }
  return out;
};
const withEraseRoute = new Set<string>();
for (const repo of readdirSync(root)) {
  const manifest = join(root, repo, "module.json");
  if (!existsSync(manifest)) continue;
  const id = String(JSON.parse(readFileSync(manifest, "utf8")).module ?? "").toLowerCase();
  const backends = ["Backend", "backend"].map((d) => join(root, repo, d)).filter((d) => existsSync(d));
  if (id && backends.some((d) => pyFiles(d).some((f) => readFileSync(f, "utf8").includes('tags=["rights"]')))) {
    withEraseRoute.add(id);
  }
}
const asked = new Set(parts.map((p) => p.module));
// M19 (reports and dashboards) isn't running and the shell doesn't reach it, so it holds nothing to delete.
// The day the proxy knows it, it must be asked: this exception ends by itself.
const unreachable = new Set(["m19"].filter((m) => !Object.values(owner).includes(m)));
check("every module with an erase route is asked", [...withEraseRoute].filter((m) => !asked.has(m) && !unreachable.has(m)).sort(), []);
// M03's repo has no module.json, so the scan above cannot see its route: named here instead (2026-12-25).
check("the GitHub module is asked", asked.has("m03"), true);
check("the skill graph is one of them", parts.some((p) => p.module === "m04"), true);
const wrong: string[] = [];
for (const part of parts) {
  const key = firstMatch(keys, part.path);
  const got = key ? owner[nouns[keys.indexOf(key)]!] : "nobody";
  if (got !== part.module) wrong.push(`${part.path} -> ${got} (wanted ${part.module})`);
}
check("each erase reaches its own module", wrong, []);

const settings = readFileSync(new URL("../src/pages/Settings.tsx", import.meta.url), "utf8");
check("the confirmation lists the same parts that are requested", settings.includes("ERASE_REQUEST.map("), true);
check("the request uses that same scope", erase.includes("eraseParts(candidateId, ERASE_REQUEST)"), true);
check("the button describes a request for the listed data", settings.includes("Request deletion of the listed data"), true);
check("no blanket success or narrower profile-only button", /Deleted from all|Delete my skill graph and profile|Delete everything/.test(settings), false);
