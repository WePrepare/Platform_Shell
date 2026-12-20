/**
 * The welcome's steps, and whether their count can be quoted yet.
 *
 * The courses step exists only for a student who picks a programme and a semester, and that is picked on
 * the first step. The first step used to quote a total that counted courses ("Step 1 of 5"), and a student
 * who then left it without a programme saw "Step 2 of 4" (20 Dec live run, row 1). Until the programme and
 * semester are chosen, the first step now quotes no total at all; from the second step on the count is
 * settled and does not move.
 */
export type WelcomeStep = "you" | "courses" | "drives" | "rhythm" | "consent";

export interface WelcomeSteps {
  keys: WelcomeStep[];
  /** True when "Step n of N" can be said: N will not change under the student. */
  settled: boolean;
}

export function welcomeSteps(opts: {
  step: number;
  /** A programme and a semester have been chosen: the courses step is certain. */
  hasProgramme: boolean;
  askConsent: boolean;
}): WelcomeSteps {
  const { step, hasProgramme, askConsent } = opts;
  const keys: WelcomeStep[] = [
    "you",
    ...(step === 0 || hasProgramme ? (["courses"] as const) : []),
    "drives",
    "rhythm",
    ...(askConsent ? (["consent"] as const) : []),
  ];
  return { keys, settled: step > 0 || hasProgramme };
}
