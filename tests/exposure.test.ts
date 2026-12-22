/**
 * The start-up check for module ports that answer on the network
 * (server/exposure.ts). Real sockets.
 *
 *   npm test
 */
import { createServer, type AddressInfo, type Server } from "node:net";

import { externalAddresses, openPorts } from "../server/exposure.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const listen = (server: Server) =>
  new Promise<number>((done) => server.listen(0, "127.0.0.1", () => done((server.address() as AddressInfo).port)));

const nic = (address: string, internal: boolean) => ({ address, internal }) as never;
check(
  "only addresses others can reach",
  externalAddresses({ lo: [nic("127.0.0.1", true), nic("::1", true)], eth: [nic("10.0.0.5", false), nic("fe80::1", false), nic("2001:db8::5", false)] }),
  ["10.0.0.5", "2001:db8::5"],
);

const server = createServer((socket) => socket.destroy());
const open = await listen(server);
const gone = createServer();
const closed = await listen(gone);
await new Promise((done) => gone.close(done));

check(
  "an answering port is named, a closed one is not",
  await openPorts({ m01: open, m02: closed }, ["127.0.0.1"]),
  [{ mod: "m01", port: open, address: "127.0.0.1" }],
);
check("once per module", (await openPorts({ m01: open }, ["127.0.0.1", "127.0.0.1"])).length, 1);

const started = Date.now();
// 192.0.2.1 is reserved for documentation: nothing answers.
check("a silent address finds nothing", await openPorts({ m01: open }, ["192.0.2.1"], 200), []);
check("and does not hang", Date.now() - started < 2000, true);

server.close();
