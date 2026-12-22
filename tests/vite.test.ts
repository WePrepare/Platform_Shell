/**
 * What vite.config.ts owes the production server, and what the dev server's
 * sign-in must go on doing.
 *
 *   npm test
 */
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { loadConfigFromFile } from "vite";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

delete process.env.AUTH_MODE;
const loaded = await loadConfigFromFile(
  { command: "build", mode: "production" },
  fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
);
const plugins = (loaded!.config.plugins ?? []).flat() as any[];

/* The build carries the routing tables the production server reads. */
const emitted: { fileName: string; source: string }[] = [];
plugins
  .find((p) => p?.name === "shell-routes")
  ?.generateBundle.call({ emitFile: (file: { fileName: string; source: string }) => emitted.push(file) });
check("the build writes .routes.json", emitted.map((f) => f.fileName), [".routes.json"]);
const routes = JSON.parse(emitted[0]?.source ?? "{}");
check("M01 advertises the accepted upload formats", routes.owner?.capabilities, "m01");
check(
  "with the tables from vite.config.ts",
  [routes.api?.m01, routes.api?.audit, routes.owner?.["coding-profiles"], routes.owner?.deps, routes.screenOwner?.jd],
  [8101, 8190, "m03", "m13", "m02"],
);

check(
  "M09 owns the briefing and viva API prefixes in the production routing table",
  [routes.api?.m09, routes.owner?.["ai-daily"], routes.owner?.["ai-research"], routes.screenOwner?.["ai-research"]],
  [8109, "m09", "m09", "m09"],
);

check("production never defaults to apps on the student's computer", routes.frames, []);
const shellRoutes = plugins.find((p) => p?.name === "shell-routes");
shellRoutes.configResolved({ env: { VITE_GD_WEB_URL: "https://gd.college.test/app", VITE_SDC_URL: "" } });
shellRoutes.generateBundle.call({ emitFile: (file: { fileName: string; source: string }) => emitted.push(file) });
check("only configured frame origins are trusted", JSON.parse(emitted[1]!.source).frames, ["https://gd.college.test"]);

/* The dev server's door: demo by default, and a cookie plain http can carry. */
let door: RequestListener | undefined;
plugins
  .find((p) => p?.name === "sign-in-door")
  .configureServer({ middlewares: { use: (fn: any) => (door = (req, res) => fn(req, res, () => res.end("next"))) } });
const server = createServer(door!);
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

check("dev is demo unless asked", await (await fetch(`${url}/auth/me`)).json(), { mode: "demo", session: null });
check("no codes in demo", (await fetch(`${url}/auth/code`, { method: "POST", body: "{}" })).status, 404);
const cleared = (await fetch(`${url}/auth/signout`, { method: "POST" })).headers.get("set-cookie") ?? "";
check("the dev cookie is not Secure", [cleared.includes("HttpOnly"), cleared.includes("Secure")], [true, false]);
check("anything else passes on", await (await fetch(`${url}/jd`)).text(), "next");

server.closeAllConnections();
server.close();
