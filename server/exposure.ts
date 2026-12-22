/**
 * Module ports must answer this machine only: one reachable from the network is
 * a way round the sign-in door. At start-up the shell tries them on the
 * machine's own network addresses and says which answer. It cannot see a
 * firewall in front, or a module started later.
 */
import { connect } from "node:net";
import { networkInterfaces } from "node:os";

/** Addresses another machine could use. IPv6 link-local ones need a zone to dial, so they are left out. */
export function externalAddresses(interfaces = networkInterfaces()): string[] {
  return Object.values(interfaces)
    .flatMap((list) => list ?? [])
    .filter((nic) => !nic.internal && !/^fe80:/i.test(nic.address))
    .map((nic) => nic.address);
}

function answers(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ host, port });
    const settle = (open: boolean) => {
      socket.destroy();
      done(open);
    };
    socket.setTimeout(timeoutMs, () => settle(false));
    socket.once("connect", () => settle(true));
    socket.once("error", () => settle(false));
  });
}

/** One entry per module whose port accepts a connection on any of `addresses`. */
export async function openPorts(
  api: Record<string, number>,
  addresses: string[],
  timeoutMs = 500,
): Promise<{ mod: string; port: number; address: string }[]> {
  const found = await Promise.all(
    Object.entries(api).map(async ([mod, port]) => {
      const open = await Promise.all(addresses.map((address) => answers(address, port, timeoutMs)));
      const address = addresses[open.indexOf(true)];
      return address === undefined ? [] : [{ mod, port, address }];
    }),
  );
  return found.flat();
}
