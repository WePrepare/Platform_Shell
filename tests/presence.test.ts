/**
 * M23 (Immersiveness) is a library the interview screen imports: the shell aliases its source, and a clone without it
 * still starts, with every head facing the student.
 *
 *   npm test
 */
import { readFileSync } from "node:fs";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const vite = read("vite.config.ts");
check("its source is aliased", vite.includes(`"@ai/m23-immersiveness": sibling("Immersiveness/src/index.ts")`), true);
check("a clone without it gets a stub", vite.includes(`"@ai/m23-immersiveness": resolve(here, "src/stubs/m23.ts")`), true);
check(
  "typecheck has the same fallback",
  read("tsconfig.json").includes(`"@ai/m23-immersiveness": ["../Immersiveness/src/index.ts", "./src/stubs/m23.ts"]`),
  true,
);

check("its styles are built", read("src/theme.css").includes(`@source "../../Immersiveness/src";`), true);

const stub = await import("../src/stubs/m23.ts").catch(() => null);
const gaze = stub?.createPanelGaze({ now: () => 0, random: () => 0 });
check("the stub turns nobody", gaze?.toward({ panelists: ["a"], speaker: "a" }, {}, "a"), null);
