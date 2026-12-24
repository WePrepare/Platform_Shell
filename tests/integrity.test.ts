/**
 * M18 (Integrity) is mounted: a student finds it in the menu, an administrator finds the appeals, its requests reach
 * its own backend, and a clone without the module still starts.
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
const block = (text: string, start: string, end: string) => {
  const from = text.indexOf(start);
  return from < 0 ? "" : text.slice(from, text.indexOf(end, from));
};

const vite = read("vite.config.ts");
const main = read("src/main.tsx");
const SRC = "Integrity/Frontend/frontend_M18_Integrity/src";

check("backend port", /m18: 8118/.test(vite), true);
check("/v1/integrity is M18's", /integrity: "m18"/.test(block(vite, "const OWNER", "};")), true);
check("the /integrity screens' /v1/deps are M18's", /integrity: "m18"/.test(block(vite, "const SCREEN_OWNER", "};")), true);
check("the module's source is aliased", vite.includes(`"@ai/m18": sibling("${SRC}/index.ts")`), true);
check("a clone without it gets a stub", /"@ai\/m18": resolve\(here, "src\/stubs\/m18\.tsx"\)/.test(vite), true);
check("typecheck has the same fallback", read("tsconfig.json").includes(`"@ai/m18": ["../${SRC}/index.ts", "./src/stubs/m18.tsx"]`), true);
check("its styles are built", read("src/theme.css").includes(`@source "../../${SRC}";`), true);

check("its routes are mounted", main.includes("{m18Routes}"), true);
check("mock interviews use the Integrity session wrapper when installed", main.includes("{createM06Routes(IntegritySession)}"), true);
check("mock interviews remain available without Integrity installed", read("src/stubs/m18.tsx").includes("export const IntegritySession = undefined"), true);
check("it is no longer a placeholder", /const BUILT = new Set\(\[[^\]]*"M18"/.test(main), true);
check("the registry's /m18 still leads there", main.includes('<Route path="/m18" element={<Navigate to="/integrity" replace />} />'), true);
// Since the 24 Dec landing (A56) the rail is seven places; Integrity check is a tool on the Prepare shelf.
check("students find it on the Prepare shelf", /to: "\/integrity", label: "Integrity check"/.test(block(main, "const PREPARE_TOOLS", "\n];")), true);
check("administrators find the appeals", /to: "\/integrity\/review", label: "Integrity appeals"/.test(block(main, "const ADMIN_NAV", "\n];")), true);
check("the appeals page is not turned away as a student's page", block(main, "const STAFF_TOO", ";").includes('"/integrity/review"'), true);

const dep = JSON.parse(read("module.json")).depends_on.find((d: { module: string }) => d.module === "M18");
check("start.bat knows it", [dep?.repo, dep?.base_url, dep?.required], ["https://github.com/WePrepare/Integrity", "http://127.0.0.1:8118", false]);
