/** The browser's side of `signInEnded.ts`: when to ask, and what to do when the sign-in is over. */
import { ApiError, getSession, signOut } from "@ai/core";

import { signInCheck, type DoorAnswer } from "./signInEnded";

let ended = false;

/** True on the sign-in page when the student was brought there because their sign-in ran out. */
export const signInRanOut = (): boolean => ended;

/** They are signed in again: the next visit to the sign-in page is an ordinary one. */
export const signedInAgain = (): void => {
  ended = false;
};

const check = signInCheck({
  ask: async () => {
    const answer = await fetch("/auth/me");
    const json = (answer.headers.get("content-type") ?? "").includes("json");
    return answer.ok && json ? ((await answer.json()) as DoorAnswer) : null;
  },
  signedIn: () => getSession() !== null,
  end: () => {
    ended = true;
    signOut();
  },
});

/** A read or a write failed: if it was refused for want of a sign-in, see whether that is over. */
export function noticeRefusal(error: unknown): void {
  if (error instanceof ApiError && error.status === 401) void check();
}

/** Once at the start, and each time the student comes back to a page left open. */
export function watchSignIn(): void {
  void check();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void check();
  });
}
