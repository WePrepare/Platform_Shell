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

/** How long the stamping takes (the stamp comes down, presses, lifts away, and the imprint holds), and how long the
 *  promise stays, before the interview opens. */
const STAMP_MS = 2300;
const BRIDGE_MS = 3000;

/** The rubber stamp itself: a lacquered handle with a highlight, a collar, a block and a green rubber pad, drawn in a
 *  three-quarter view and shaded so it reads as an object. Its pad's bottom edge is the point that meets the paper. */
function StampTool() {
  return (
    <svg className="wf-tool-art" viewBox="0 0 200 270" aria-hidden="true">
      <defs>
        <linearGradient id="wf-lacquer" x1="0" x2="1">
          <stop offset="0" stopColor="#0d100f" />
          <stop offset=".32" stopColor="#3a413e" />
          <stop offset=".5" stopColor="#1d2220" />
          <stop offset="1" stopColor="#070908" />
        </linearGradient>
        <linearGradient id="wf-collar" x1="0" x2="1">
          <stop offset="0" stopColor="#1a1f1d" />
          <stop offset=".35" stopColor="#6b736f" />
          <stop offset="1" stopColor="#141816" />
        </linearGradient>
        <linearGradient id="wf-block-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4d5552" />
          <stop offset="1" stopColor="#2a302e" />
        </linearGradient>
        <linearGradient id="wf-block-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#252b29" />
          <stop offset="1" stopColor="#0b0e0d" />
        </linearGradient>
      </defs>
      {/* the handle: a bulb, a waist, and a flare down to the collar */}
      <path d="M100 8c26 0 40 22 40 50 0 24-12 40-22 52-6 8-7 14-7 22v20h-22v-20c0-8-1-14-7-22-10-12-22-28-22-52 0-28 14-50 40-50Z" fill="url(#wf-lacquer)" />
      <path d="M84 30c-8 10-10 26-6 42 3 12 10 22 15 30" fill="none" stroke="#fff" strokeOpacity=".38" strokeWidth="6" strokeLinecap="round" />
      <path d="M88 152h24l6 12H82Z" fill="url(#wf-lacquer)" />
      {/* the collar */}
      <rect x="76" y="162" width="48" height="12" rx="5" fill="url(#wf-collar)" />
      {/* the block: its top face, then its front, with a bevel of light along the edge */}
      <path d="M44 176h112l22 18H22Z" fill="url(#wf-block-top)" />
      <rect x="22" y="194" width="156" height="40" rx="4" fill="url(#wf-block-front)" />
      <path d="M26 197h148" stroke="#fff" strokeOpacity=".22" strokeWidth="2" />
      {/* the rubber, inked green */}
      <rect x="26" y="234" width="148" height="10" rx="2" fill="#0f5a45" />
      <rect x="26" y="242" width="148" height="3" rx="1.5" fill="#176b55" />
    </svg>
  );
}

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

  // The stamp comes down beside Go, where the student is looking: a stamp nobody sees is no stamp (found recording the
  // welcome, 2026-12-22, when it landed at the head of the sheet, off the screen).
  const go = () => {
    if (pressed) return;
    setPressed(true);
    onGo();
    setStage("stamp");
  };

  return (
    <>
      <div className={`wf-sheet relative ${stage !== "sheet" ? "wf-pressed" : ""}`}>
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

        <div className="relative mt-6 flex flex-wrap items-center gap-2">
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
          {stage !== "sheet" && (
            <div className="wf-zone">
              {/* The stamp comes down onto the paper and lifts away; what it leaves is the imprint. */}
              <div className="wf-shadow" aria-hidden="true" />
              <div className="wf-tool" aria-hidden="true">
                <StampTool />
              </div>
              <div className="wf-stamp" role="status">
                <span className="wf-stamp-small">You've been onboarded</span>
                <span className="wf-stamp-big">Welcome to WePrepare</span>
              </div>
            </div>
          )}
        </div>
        {notes}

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
