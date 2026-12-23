import assert from "node:assert/strict";

import { PENDING, createPracticeStore, type Backing, type Remote } from "../src/lib/practiceStore.ts";

// Live coding's progress and drafts, kept with the account (e2e 2026-12-20, finding 25).

function browser(initial: Record<string, string> = {}): Backing & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), keys: () => [...data.keys()] };
}

function account(initial: Record<string, string> = {}, { down = false } = {}) {
  const data = new Map(Object.entries(initial));
  const puts: [string, string][] = [];
  const remote: Remote = {
    list: async () => {
      if (down) throw new Error("away");
      return Object.fromEntries(data);
    },
    put: async (k, v) => {
      if (down) throw new Error("away");
      puts.push([k, v]);
      data.set(k, v);
    },
  };
  return { remote, data, puts, setDown: (d: boolean) => (down = d) };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

// A new laptop: nothing here, everything on the account.
{
  const here = browser();
  const acct = account({ progress: '{"two-sum":{"solved":true}}', "buf:two-sum:python": "def f(): pass" });
  const store = createPracticeStore(here, acct.remote);
  assert.equal(await store.pull(), true);
  assert.equal(store.getItem("progress"), '{"two-sum":{"solved":true}}');
  assert.equal(store.getItem("buf:two-sum:python"), "def f(): pass");
}

// A write goes to both, and is no longer pending once the account has it.
{
  const here = browser();
  const acct = account();
  const store = createPracticeStore(here, acct.remote);
  store.setItem("progress", "1");
  await settle();
  assert.deepEqual(acct.puts, [["progress", "1"]]);
  assert.deepEqual(JSON.parse(here.data.get(PENDING) ?? "[]"), []);
}

// Written while the account was away: sent on the next pull, not overwritten by the older copy.
{
  const here = browser();
  const acct = account({ "buf:a:python": "old" });
  const store = createPracticeStore(here, acct.remote);
  acct.setDown(true);
  store.setItem("buf:a:python", "new");
  await settle();
  assert.deepEqual(JSON.parse(here.data.get(PENDING) ?? "[]"), ["buf:a:python"]);
  acct.setDown(false);
  assert.equal(await store.pull(), true);
  assert.equal(store.getItem("buf:a:python"), "new");
  await settle();
  assert.equal(acct.data.get("buf:a:python"), "new");
  assert.deepEqual(JSON.parse(here.data.get(PENDING) ?? "[]"), []);
}

// Practice this browser kept before the account did is sent up, once.
{
  const here = browser({ progress: "mine" });
  const acct = account();
  const store = createPracticeStore(here, acct.remote);
  await store.pull();
  await settle();
  assert.deepEqual(acct.puts, [["progress", "mine"]]);
}

// The account away on open: the page works from this browser and says so.
{
  const here = browser({ progress: "mine" });
  const store = createPracticeStore(here, account({}, { down: true }).remote);
  assert.equal(await store.pull(), false);
  assert.equal(store.getItem("progress"), "mine");
}

// A guest has no account: nothing is sent.
{
  const here = browser();
  const store = createPracticeStore(here, null);
  store.setItem("progress", "1");
  assert.equal(await store.pull(), true);
  assert.equal(here.data.get(PENDING), undefined);
}

// 24 Dec audit, A83 (Codex CX36): where a draft is kept is said, never implied.
{
  const here = browser();
  const acct = account();
  const store = createPracticeStore(here, acct.remote);
  let calls = 0;
  store.subscribe(() => calls++);
  store.setItem("buf:a:python", "x");
  assert.equal(store.where("buf:a:python"), "device");
  await settle();
  assert.equal(store.where("buf:a:python"), "account");
  assert.ok(calls > 0);
}

// A refused send: on this device only, and Retry sends it when the account is back.
{
  const here = browser();
  const acct = account({}, { down: true });
  const store = createPracticeStore(here, acct.remote);
  store.setItem("buf:a:python", "x");
  await settle();
  assert.equal(store.where("buf:a:python"), "device");
  acct.setDown(false);
  store.retry();
  await settle();
  assert.equal(store.where("buf:a:python"), "account");
  assert.equal(acct.data.get("buf:a:python"), "x");
}

// Blocked browser storage and a refused send: only in this tab.
{
  const memory = new Set<string>();
  const here = browser();
  const blocked: Backing = { ...here, set: (k, v) => { memory.add(k); here.data.set(k, v); }, durable: (k) => !memory.has(k) };
  const store = createPracticeStore(blocked, account({}, { down: true }).remote);
  store.setItem("buf:a:python", "x");
  await settle();
  assert.equal(store.where("buf:a:python"), "tab");
}

// An older request that finishes last never wins: sends for one key go one at a time, newest last.
{
  const here = browser();
  const landed: string[] = [];
  const releases: (() => void)[] = [];
  const slow: Remote = {
    list: async () => ({}),
    put: (_k, v) => new Promise<void>((done) => releases.push(() => { landed.push(v); done(); })),
  };
  const store = createPracticeStore(here, slow);
  store.setItem("buf:a:python", "one");
  store.setItem("buf:a:python", "two");
  store.setItem("buf:a:python", "three");
  assert.equal(releases.length, 1, "only one send in flight");
  releases[0]();
  await settle();
  assert.equal(store.where("buf:a:python"), "device", "not saved to the account before the newest text lands");
  assert.equal(releases.length, 2, "the newest text waits, the middle one is skipped");
  releases[1]();
  await settle();
  assert.deepEqual(landed, ["one", "three"]);
  assert.equal(store.where("buf:a:python"), "account");
}

// A guest's drafts are on this device.
{
  const store = createPracticeStore(browser(), null);
  store.setItem("buf:a:python", "x");
  assert.equal(store.where("buf:a:python"), "device");
}

console.log("practiceStore: ok");
