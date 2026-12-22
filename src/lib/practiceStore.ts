/**
 * Live coding: progress and drafts kept with the student's account, and in this browser as a cache.
 *
 * The page kept them in localStorage only, so a student who changed laptop started again (e2e 2026-12-20,
 * finding 25). M07 now keeps them per signed-in student (`/v1/coding/practice/state`). This browser's copy
 * still answers every read at once, and every write goes to both.
 *
 * When the page opens, `pull` takes M07's copy, except for what this browser wrote that M07 never
 * received: those keys are marked pending until M07 confirms them, so an edit made while M07 was away is
 * sent, not overwritten by an older copy. Anything this browser holds that M07 lacks (practice from before
 * this change) is sent too.
 */

/** This browser's storage, already scoped to the student. */
export interface Backing {
  get(key: string): string | null;
  set(key: string, value: string): void;
  keys(): string[];
}

/** M07, or whatever stands in for it in a test. */
export interface Remote {
  list(): Promise<Record<string, string>>;
  put(key: string, value: string): Promise<unknown>;
}

export interface PracticeStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  /** Bring M07's copy into this browser and send what it lacks. Resolves `false` when M07 did not answer. */
  pull(): Promise<boolean>;
}

/** Keys written here and not yet confirmed by M07. */
export const PENDING = "__pending";

export function createPracticeStore(local: Backing, remote: Remote | null): PracticeStore {
  const pending = (): Set<string> => {
    try {
      const parsed = JSON.parse(local.get(PENDING) ?? "[]");
      return new Set(Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : []);
    } catch {
      return new Set();
    }
  };
  const mark = (key: string, on: boolean) => {
    const keys = pending();
    if (on === keys.has(key)) return;
    if (on) keys.add(key);
    else keys.delete(key);
    local.set(PENDING, JSON.stringify([...keys]));
  };
  const send = (key: string, value: string) => {
    if (!remote) return;
    mark(key, true);
    remote.put(key, value).then(
      () => {
        // Only if nothing newer was written meanwhile; a newer write sends itself.
        if (local.get(key) === value) mark(key, false);
      },
      () => undefined,
    );
  };
  return {
    getItem: (key) => local.get(key),
    setItem(key, value) {
      local.set(key, value);
      send(key, value);
    },
    async pull() {
      if (!remote) return true;
      let server: Record<string, string>;
      try {
        server = await remote.list();
      } catch {
        return false;
      }
      const waiting = pending();
      for (const [key, value] of Object.entries(server)) {
        if (key !== PENDING && !waiting.has(key)) local.set(key, value);
      }
      for (const key of local.keys()) {
        if (key === PENDING) continue;
        const value = local.get(key);
        if (value !== null && (waiting.has(key) || !(key in server))) send(key, value);
      }
      return true;
    },
  };
}
