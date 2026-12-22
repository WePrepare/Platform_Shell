/**
 * `npm start` (server/serve.ts): the production server as a process, with only
 * the environment to configure it.
 *
 *   npm test
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { externalAddresses } from "../server/exposure.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const entry = fileURLToPath(new URL("../server/serve.ts", import.meta.url));

/** Start it; resolve once it says where it listens, or once it exits. */
function start(env: Record<string, string>) {
  const child = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", entry], {
    env: { ...process.env, AUTH_SECRET: "", AUTH_DOMAINS: "", ...env },
  });
  let output = "";
  return new Promise<{ output: () => string; url?: string; code?: number | null; stop: () => void }>((done) => {
    const timer = setTimeout(() => done({ output: () => output, stop: () => child.kill() }), 8000);
    const settle = (more: { url?: string; code?: number | null }) => {
      clearTimeout(timer);
      done({ output: () => output, stop: () => child.kill(), ...more });
    };
    const read = (chunk: Buffer) => {
      output += chunk;
      const url = /listening on (http:\/\/\S+)/.exec(output)?.[1];
      if (url) settle({ url });
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("exit", (code) => settle({ code }));
  });
}

const dist = mkdtempSync(join(tmpdir(), "shell-serve-"));
writeFileSync(join(dist, "index.html"), "<title>shell</title>");

const unbuilt = await start({ SHELL_DIST: dist, PORT: "0" });
check("without the routing tables it will not start", [unbuilt.code, unbuilt.output().includes("npm run build")], [1, true]);
unbuilt.stop();

writeFileSync(join(dist, ".routes.json"), JSON.stringify({ api: {}, owner: {}, screenOwner: {} }));
for (const [name, value] of [["unset", ""], ["badly typed", "*.college.edu"]] as const) {
  const closed = await start({ SHELL_DIST: dist, PORT: "0", AUTH_DOMAINS: value });
  check(`AUTH_DOMAINS ${name}: it will not start`, [closed.code, closed.output().includes("AUTH_DOMAINS")], [1, true]);
  closed.stop();
}

const noSecret = await start({ SHELL_DIST: dist, PORT: "0", AUTH_DOMAINS: "college.edu" });
check("without AUTH_SECRET it will not start", [noSecret.code, noSecret.output().includes("AUTH_SECRET")], [1, true]);
noSecret.stop();

const up = await start({ SHELL_DIST: dist, PORT: "0", AUTH_MODE: "demo", AUTH_DOMAINS: "college.edu", AUTH_SECRET: "s".repeat(32) });
check("it listens, on this machine only", up.url?.startsWith("http://127.0.0.1:"), true);
if (up.url) {
  check("it serves the build", (await (await fetch(up.url)).text()).includes("<title>shell</title>"), true);
  check("AUTH_MODE=demo does not open it", await (await fetch(`${up.url}/auth/me`)).json(), { mode: "email", session: null });
}
check("it says where the codes go", up.output().includes("auth_outbox.log"), true);
up.stop();

/* A module listening on every address is named at start-up. */
if (externalAddresses().length) {
  const exposed = createServer((socket) => socket.destroy());
  await new Promise<void>((done) => exposed.listen(0, "0.0.0.0", done));
  const api = { m01: (exposed.address() as AddressInfo).port };
  writeFileSync(join(dist, ".routes.json"), JSON.stringify({ api, owner: {}, screenOwner: {} }));
  const warned = await start({ SHELL_DIST: dist, PORT: "0", AUTH_DOMAINS: "college.edu", AUTH_SECRET: "s".repeat(32) });
  for (let i = 0; i < 30 && !warned.output().includes("WARNING: m01"); i++) await new Promise((done) => setTimeout(done, 100));
  check("an exposed module port is named", warned.output().includes("WARNING: m01"), true);
  warned.stop();
  exposed.close();
} else {
  console.log("SKIP an exposed module port is named: this machine has no network address");
}

const ephemeral = await start({ SHELL_DIST: dist, PORT: "0", AUTH_DOMAINS: "college.edu", AUTH_ALLOW_EPHEMERAL_SECRET: "1" });
check("a throwaway secret needs asking for", [ephemeral.url?.startsWith("http://127.0.0.1:"), ephemeral.output().includes("end when the shell restarts")], [true, true]);
ephemeral.stop();
const short = await start({ SHELL_DIST: dist, PORT: "0", AUTH_DOMAINS: "college.edu", AUTH_SECRET: "short" });
check("a short secret is refused", [short.code, short.output().includes("at least 32")], [1, true]);
short.stop();

rmSync(dist, { recursive: true, force: true });
