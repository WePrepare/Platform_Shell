/**
 * Regressions for what the deployment clearance found (WePrepare/Deployment_Analysis FINDINGS).
 *
 * - A4: the System page listed 8 of the 18 backends from a hand-kept list.
 *   It now reads module.json; every backend must be on it and reachable
 *   through the /sys/<mod> proxy, at its own health path.
 * - B3: the dev server served every keys.txt and dev.db at /@fs/<path>.
 * - H2: the audit proxy fell back to a token written into this file.
 *
 *   npm test
 */
import { readFileSync } from "node:fs";

import manifest from "../module.json" with { type: "json" };
import { BACKENDS } from "../src/lib/backends.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const deps = manifest.depends_on as { module: string; base_url: string; health_path?: string }[];
const ids = BACKENDS.map((b) => b.id);

check(
  "every backend in module.json is on the System page",
  [...ids].sort(),
  deps.map((d) => d.module.toLowerCase()).sort(),
);
check(
  "each at the port module.json gives it",
  BACKENDS.filter((b) => b.port !== Number(new URL(deps.find((d) => d.module.toLowerCase() === b.id)!.base_url).port)).map((b) => b.id),
  [],
);
check("M07 keeps its own health path", BACKENDS.find((b) => b.id === "m07")?.health, "/api/health");

const vite = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");
const apiStart = vite.indexOf("const API = {");
const apiTable = vite.slice(apiStart, vite.indexOf("}", apiStart));
const proxied = new Set([...apiTable.matchAll(/^\s*(m\d+)\s*:/gm)].map((m) => m[1]));
check("each is reachable through a /sys proxy", ids.filter((id) => !proxied.has(id)), []);

for (const pattern of ["**/keys.txt", "**/*.{db,sqlite,sqlite3}", "**/.run/**", ".env"]) {
  check(`the dev server refuses ${pattern}`, vite.includes(`"${pattern}"`), true);
}
check("no service token is written into the config", /dev-token|change-?me/i.test(vite), false);
