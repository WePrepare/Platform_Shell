/**
 * Noticing that the sign-in has ended (26 Dec 2026).
 *
 * The server's sign-in lasts 12 hours; the browser remembers who it was for longer. After that every request was
 * refused while the page still greeted the student by name, and Today said "Your interviews didn't load just now".
 *
 * Kept free of imports so a test can run it under plain node.
 */

/** The door's answer to `/auth/me`, as far as it matters here. */
export interface DoorAnswer {
  mode?: string;
  session?: unknown;
}

/** Only the door's own word ends a sign-in. No answer, or a demo door that keeps no sign-ins, never does. */
export function hasEnded(answer: DoorAnswer | null): boolean {
  return answer?.mode === "email" && !answer.session;
}

export interface Watch {
  /** Ask the door, `/auth/me`. Null when it could not say. */
  ask(): Promise<DoorAnswer | null>;
  /** Is somebody signed in, as far as this browser remembers? */
  signedIn(): boolean;
  end(): void;
}

/** A check that asks once however many requests were refused together, and ends the sign-in only when it is over. */
export function signInCheck(watch: Watch): () => Promise<void> {
  let asking: Promise<void> | null = null;
  return () => {
    if (!watch.signedIn()) return Promise.resolve();
    asking ??= watch
      .ask()
      .catch(() => null)
      .then((answer) => {
        if (hasEnded(answer) && watch.signedIn()) watch.end();
      })
      .finally(() => {
        asking = null;
      });
    return asking;
  };
}
