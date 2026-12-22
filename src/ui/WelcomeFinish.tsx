/**
 * The welcome's last page (the owner, 2026-12-22).
 *
 * "Once the student is ready to go ahead for the interview, a small page appears which shows all the things:
 * his name, resume, basic things about him, the grades he entered, what he feels about himself, what he feels
 * about WePrepare, how it's going to help. All five circles are covered and he is asked to click Go. Whenever
 * he clicks Go, a stamp comes down on the paper: 'Welcome to WePrepare' ... then 'Academically qualified →
 * Industry ready', which then goes to the interview page."
 *
 * So: one sheet of paper with what the student told us, three questions in their own words, and Go. Go stamps
 * the sheet ("You've been onboarded · Welcome to WePrepare"), then the screen turns to the promise the website
 * makes, academically qualified → industry ready, and the first interview opens. The Welcome saves the answers
 * and builds the interview while this plays; `onFinished` is called when it has played to the end. Styles:
 * `.wf-*` in theme.css.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

export type OwnWords = { self: string; weprepare: string; help: string };

export const OWN_WORDS_ASKED: { key: keyof OwnWords; label: string; hint: string }[] = [
  { key: "self", label: "How do you see yourself right now?", hint: "Where you're strong, where you're not sure yet." },
  { key: "weprepare", label: "What do you think of WePrepare so far?", hint: "Honestly. It helps us more than praise." },
  { key: "help", label: "How do you expect it to help you?", hint: "The one thing you'd like to be better at." },
];

/** How long the stamp holds on the paper, and how long the promise stays, before the interview opens. */
const STAMP_MS = 1500;
const BRIDGE_MS = 3000;

export function WelcomeFinish({
  name,
  rows,
  words,
  onWords,
  notes,
  ready,
  onGo,
  onLater,
  onFinished,
}: {
  name: string;
  /** What the student told us, as label and value. A row with no value is left out. */
  rows: [string, string][];
  words: OwnWords;
  onWords: (w: OwnWords) => void;
  /** Small print under the buttons: the first goal, the drive, consent. */
  notes?: ReactNode;
  /** The first interview is built and can open. */
  ready: boolean;
  onGo: () => void;
  onLater: () => void;
  onFinished: () => void;
}) {
  const [stage, setStage] = useState<"sheet" | "stamp" | "bridge" | "end">("sheet");
  const [pressed, setPressed] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  // The Welcome re-renders while this plays (the interview gets built): the timers must not restart.
  const finished = useRef(onFinished);
  finished.current = onFinished;

  useEffect(() => {
    if (stage === "stamp") {
      const t = window.setTimeout(() => setStage("bridge"), STAMP_MS);
      return () => window.clearTimeout(t);
    }
    if (stage === "bridge") {
      const t = window.setTimeout(() => setStage("end"), BRIDGE_MS);
      return () => window.clearTimeout(t);
    }
    if (stage === "end") finished.current();
  }, [stage]);

  // Go sits at the foot of the sheet and the stamp lands at its head, so the head comes into view first: a stamp
  // nobody sees is no stamp (found recording the welcome, 2026-12-22).
  const go = () => {
    if (pressed) return;
    setPressed(true);
    onGo();
    const top = paper.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) {
      paper.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      window.setTimeout(() => setStage("stamp"), 600);
    } else setStage("stamp");
  };

  return (
    <>
      <div ref={paper} className={`wf-sheet relative ${stage !== "sheet" ? "wf-pressed" : ""}`}>
        <p className="text-xs font-medium text-ink-faint">Before your first interview</p>
        <h1 className="mt-2 text-title font-semibold text-ink">{name || "You"}</h1>
        <p className="mt-1 text-[0.9375rem] text-ink-soft">Everything you told us, on one page. All five circles are yours.</p>

        <dl className="mt-6 border-t border-line">
          {rows
            .filter(([, value]) => value.trim())
            .map(([label, value]) => (
              <div key={label} className="grid grid-cols-1 gap-0.5 border-b border-line py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
                <dt className="text-sm text-ink-faint">{label}</dt>
                <dd className="text-sm text-ink">{value}</dd>
              </div>
            ))}
        </dl>

        <h2 className="mt-8 text-[0.9375rem] font-semibold text-ink">In your own words</h2>
        <p className="mt-1 text-sm text-ink-soft">A line or two each. The team reads them; nothing here is scored.</p>
        <div className="mt-4 space-y-4">
          {OWN_WORDS_ASKED.map(({ key, label, hint }) => (
            <label key={key} className="block text-sm font-medium text-ink">
              {label}
              <span className="ml-1.5 font-normal text-ink-faint">{hint}</span>
              <textarea
                rows={2}
                maxLength={500}
                value={words[key]}
                disabled={pressed}
                onChange={(e) => onWords({ ...words, [key]: e.target.value })}
                className="mt-1.5 block w-full resize-y rounded-lg border border-line bg-canvas px-3 py-2 text-[0.9375rem] font-normal text-ink outline-none focus:border-brand"
              />
            </label>
          ))}
        </div>

        <p className="mt-8 text-[0.9375rem] leading-relaxed text-ink">
          Prepare hardest and rank at the top, and we'll help you land referrals at top MNCs. The offer letter you win
          yourself.
        </p>
        <p className="mt-2 text-sm text-ink-soft">
          Your first interview is 15 minutes of practice, with hints on. You'll leave with notes on every answer.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={go}
            disabled={pressed}
            className="bg-brand-gradient inline-flex h-11 items-center rounded-xl px-7 text-sm font-semibold text-white shadow-glow disabled:opacity-60"
          >
            Go
          </button>
          {!pressed && (
            <button type="button" onClick={onLater} className="h-11 rounded-xl px-4 text-sm text-ink-soft hover:text-ink">
              Look around first
            </button>
          )}
        </div>
        {notes}

        {stage !== "sheet" && (
          <div className="wf-stamp" role="status">
            <span className="wf-stamp-small">You've been onboarded</span>
            <span className="wf-stamp-big">Welcome to WePrepare</span>
          </div>
        )}
      </div>

      {(stage === "bridge" || stage === "end") && (
        <div className="wf-bridge" role="status" aria-live="polite">
          <p className="wf-bridge-line">
            <span className="wf-from">Academically qualified</span>
            <svg className="wf-arrow" viewBox="0 0 120 24" aria-hidden="true">
              <path d="M4 12h108M100 3l12 9-12 9" pathLength={1} />
            </svg>
            <span className="wf-to">Industry ready</span>
          </p>
          <p className="wf-bridge-note">{ready ? "Your first interview is next." : "Building your first interview…"}</p>
        </div>
      )}
    </>
  );
}
