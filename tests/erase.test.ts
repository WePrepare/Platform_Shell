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
import { readFileSync } from "node:fs";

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

check("every part was read", parts.length, 11);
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
