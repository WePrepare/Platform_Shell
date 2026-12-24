/**
 * The welcome's place in the browser history: each step, and the finish sheet,
 * is its own entry, so the browser's Back goes to the step before instead of
 * leaving the app (24 Dec 2026). The answers stay in the page; only the place
 * is kept here.
 */
export interface WelcomeView {
  step: number;
  /** The finish sheet. `step` is the one it was reached from. */
  done: boolean;
}

export type WelcomeNavigate = {
  (to: string, options: { state: unknown; replace?: boolean }): void | Promise<void>;
  (delta: number): void | Promise<void>;
};

const read = (value: unknown): WelcomeView | null => {
  const view = value as Partial<WelcomeView> | null | undefined;
  return typeof view?.step === "number" ? { step: view.step, done: view.done === true } : null;
};

/** What a history entry shows. One with nothing of ours on it is the first step. */
export function viewOf(state: unknown): WelcomeView {
  return read(state) ?? { step: 0, done: false };
}

/** A new history entry, remembering the one it was opened from. */
export function goTo(navigate: WelcomeNavigate, current: unknown, to: { step: number; done?: boolean }) {
  return navigate("/welcome", { state: { step: to.step, done: to.done === true, from: viewOf(current) } });
}

/** The page's own Back. It retraces history when the entry behind is the step
 *  before; after Edit on the finish sheet it isn't, so this entry is replaced. */
export function stepBack(navigate: WelcomeNavigate, current: unknown) {
  const { step } = viewOf(current);
  const from = read((current as { from?: unknown } | null | undefined)?.from);
  if (from && !from.done && from.step === step - 1) return navigate(-1);
  return navigate("/welcome", { state: { step: Math.max(0, step - 1), done: false }, replace: true });
}
