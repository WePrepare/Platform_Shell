/**
 * What a student is told about their own Groq key (2026-12-17).
 *
 * Kept free of imports so a test can run it under plain node.
 */

/** M04's answer about the key. The key itself is never in it, only its last four characters. */
export interface AiKeyState {
  provider: string;
  saved: boolean;
  last4: string;
  saved_at: string | null;
  /** "day_limit" when a model on the key ran out of its daily allowance, "invalid" when Groq stopped accepting it. */
  problem: "" | "day_limit" | "invalid";
  problem_at: string | null;
  /** True when nothing that needs AI runs without the student's own key. */
  required: boolean;
}

export interface AiKeyNotice {
  tone: "stop" | "wait";
  title: string;
  body: string;
}

/**
 * The line on Today and on the pages that start an interview: only when something will not work.
 * With the platform's own key in use, a student who has not added one is missing nothing, so there
 * is nothing to say. Except during the closed test (`testing`): testers bring their own key (the
 * owner's decision, 25 Dec 2026), so they are asked for it, and nothing is stopped.
 */
export function keyNotice(state: AiKeyState | null | undefined, testing = false): AiKeyNotice | null {
  if (!state) return null;
  if (!state.saved) {
    return state.required
      ? {
          tone: "stop",
          title: "AI features need your free Groq key",
          body: "Open Settings to add it for interviews, reviews, vivas and mentor feedback.",
        }
      : testing
        ? {
            tone: "wait",
            title: "Add your own free Groq key",
            body: "While we're testing, your interviews should run on your own key. Settings shows how to get one.",
          }
        : null;
  }
  if (state.problem === "invalid") {
    return {
      tone: "stop",
      title: "Groq no longer accepts your key",
      body: "It may have been deleted in the Groq console. Add a new one to carry on.",
    };
  }
  if (state.problem === "day_limit") {
    // A key has a daily allowance for each of two models, and interviews move to the other when one runs
    // out: "used up" stopped a student who could still practise (26 Dec 2026, a live run).
    return {
      tone: "wait",
      title: "Your Groq key is close to today's limit",
      body: "You can still practise, but replies may be plainer and some notes may come later. It clears within 24 hours, and everything you've done is saved.",
    };
  }
  return null;
}

/** Today's next step while no interview can run: the key, and nothing beside it. */
export interface KeyStep {
  title: string;
  body: string;
  cta: string;
  why: string;
}

/**
 * Null unless the key stops the work. A line above a big "Start my first interview" button left the
 * student to find out that the button could not work (26 Dec 2026), so the button asks for the key.
 */
export function keyStep(state: AiKeyState | null | undefined): KeyStep | null {
  if (!state || keyNotice(state)?.tone !== "stop") return null;
  return state.saved
    ? {
        title: "Replace your Groq key",
        body: "Groq stopped accepting the one you saved. Make a new one on their site and paste it in Settings. Everything you've done here is kept.",
        cta: "Replace my key",
        why: "Interviews can't run until it's replaced.",
      }
    : {
        title: "Add your Groq key",
        body: "Our interviewers run on your own key. You make it on Groq's site and paste it in Settings once. The steps are there.",
        cta: "Add my key",
        why: "Interviews can't start without it.",
      };
}

export function roomKeyLabel(state: AiKeyState | null | undefined): string | null {
  const notice = keyNotice(state);
  return notice ? `${notice.title} · Settings` : null;
}

/** What was pasted, without the spaces, line breaks and quotes a copy often brings with it. */
export function cleanKey(pasted: string): string {
  return pasted.replace(/\s+/g, "").replace(/^["'`]+|["'`]+$/g, "");
}
