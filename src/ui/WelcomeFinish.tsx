/**
 * The welcome's last page (the owner, 2026-12-22): the candidate pass at full size (2026-12-23).
 *
 * "An A4 sheet with all the details we have (all 4 previous milestones), and then we ask him to cross-check. When he
 * does and presses Go, the stamp comes and lands on his resume, with 'Welcome to WePrepare' below it; then the tagline,
 * Academically qualified => Industry ready, in a stylish way; then the first interview: if he says yes we go with it,
 * else he lands on the home page."
 *
 * So: one A4 sheet, laid out like a resume, with what the student told us under each of the four milestones, an Edit
 * beside each to go back to it, and their three answers in their own words. They tick that they have checked it; Go
 * saves the answers, and a rubber stamp comes down on the sheet, presses, and lifts away, leaving "Onboarded" with
 * "Welcome to WePrepare" written below it. The screen turns to the promise the website makes, as a ticket: the student
 * tears off "Academically qualified" and "Industry ready" stays (2026-12-23). Then it asks: start the first interview now, or not now (home). Styles: `.wf-*` in theme.css.
 */
import { useEffect, useState, type ReactNode } from "react";

import { MILESTONES } from "../lib/welcomeSteps";
import { PunchHoles } from "./CandidatePass";

export type OwnWords = { self: string; weprepare: string; help: string };

/** One milestone's part of the sheet. A row with no value is left out. */
export type SheetSection = { milestone: number; title: string; rows: [string, string][] };

export const OWN_WORDS_ASKED: { key: keyof OwnWords; label: string; hint: string }[] = [
  { key: "self", label: "How do you see yourself right now?", hint: "Where you're strong, where you're not sure yet." },
  { key: "weprepare", label: "What do you think of WePrepare so far?", hint: "Honestly. It helps us more than praise." },
  { key: "help", label: "How do you expect it to help you?", hint: "The one thing you'd like to be better at." },
];

/** How long the stamping takes (down, press, lift, the imprint and the welcome written below it). */
const STAMP_MS = 2600;
/** When the choice appears under the ticket, once the stub has fallen away. */
const CHOICE_MS = 700;

/** The rubber stamp itself: a lacquered handle with a highlight, a collar, a block and a gold rubber pad, drawn in a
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
      <rect x="76" y="162" width="48" height="12" rx="5" fill="url(#wf-collar)" />
      {/* the block: its top face, then its front, with a bevel of light along the edge */}
      <path d="M44 176h112l22 18H22Z" fill="url(#wf-block-top)" />
      <rect x="22" y="194" width="156" height="40" rx="4" fill="url(#wf-block-front)" />
      <path d="M26 197h148" stroke="#fff" strokeOpacity=".22" strokeWidth="2" />
      {/* the rubber, inked gold */}
      <rect x="26" y="234" width="148" height="10" rx="2" fill="#c98f22" />
      <rect x="26" y="242" width="148" height="3" rx="1.5" fill="#e0a936" />
    </svg>
  );
}

export function WelcomeFinish({
  name,
  subtitle,
  sections,
  words,
  onWords,
  onEdit,
  onGo,
  onStart,
  starting,
  onHome,
  notes,
}: {
  name: string;
  /** Under the name, as on a resume: programme, semester, CGPA. */
  subtitle: string;
  sections: SheetSection[];
  words: OwnWords;
  onWords: (w: OwnWords) => void;
  /** Back to a milestone's first step, to change what it says. */
  onEdit: (milestone: number) => void;
  /** Go: the answers in the student's own words are saved. */
  onGo: () => void;
  /** Yes: build the first interview and open it. */
  onStart: () => void;
  /** The first interview is being built. */
  starting: boolean;
  /** Not now: the home page. */
  onHome: () => void;
  /** Small print under the choice. */
  notes?: ReactNode;
}) {
  const [stage, setStage] = useState<"sheet" | "stamp" | "promise">("sheet");
  const [checked, setChecked] = useState(false);
  const [choice, setChoice] = useState(false);
  const [torn, setTorn] = useState(false);
  const pressed = stage !== "sheet";
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  useEffect(() => {
    if (stage === "stamp") {
      const t = window.setTimeout(() => setStage("promise"), STAMP_MS);
      return () => window.clearTimeout(t);
    }
    if (torn) {
      const t = window.setTimeout(() => setChoice(true), CHOICE_MS);
      return () => window.clearTimeout(t);
    }
  }, [stage, torn]);

  const go = () => {
    if (pressed || !checked) return;
    onGo();
    setStage("stamp");
  };

  return (
    <>
      {/* One A4 sheet, laid out like a resume. The stamp lands on it, near its foot, where the student is looking. */}
      {/* A67 (24 Dec audit): once stamped, the sheet and its fields are inert, not a column of disabled controls a
          keyboard or screen reader still walks through behind the ending. */}
      <article className={`wf-a4 ${pressed ? "wf-pressed" : ""}`} inert={pressed}>
        <span className="cp-slot" aria-hidden="true" />
        {/* Four milestones behind them; the stamp punches the fifth. */}
        <PunchHoles punched={pressed ? MILESTONES.length : MILESTONES.length - 1} />
        <header className="wf-a4-head">
          <div>
            <h1 className="wf-a4-name">{name || "You"}</h1>
            {subtitle && <p className="wf-a4-sub">{subtitle}</p>}
          </div>
          <p className="wf-a4-tag">
            WePrepare candidate pass
            <br />
            Before your first interview
          </p>
        </header>

        {sections.map((s) => {
          const rows = s.rows.filter(([, value]) => value.trim());
          return (
            <section key={s.milestone} className="wf-a4-sec">
              <div className="wf-a4-sec-head">
                <h2>
                  <span className="wf-a4-num">{s.milestone + 1}</span>
                  {s.title}
                </h2>
                {!pressed && (
                  <button type="button" className="wf-a4-edit" onClick={() => onEdit(s.milestone)}>
                    Edit
                  </button>
                )}
              </div>
              <dl>
                {rows.map(([label, value]) => (
                  <div key={label} className="wf-a4-row">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}

        <section className="wf-a4-sec">
          <div className="wf-a4-sec-head">
            <h2>
              <span className="wf-a4-num">5</span>In your own words
            </h2>
          </div>
          <p className="wf-a4-note">A line or two each. The team reads them; nothing here is scored.</p>
          {OWN_WORDS_ASKED.map(({ key, label, hint }) => (
            <label key={key} className="wf-a4-words">
              <span>
                {label} <em>{hint}</em>
              </span>
              <textarea rows={2} placeholder="Type here…" maxLength={500} value={words[key]} disabled={pressed} onChange={(e) => onWords({ ...words, [key]: e.target.value })} />
            </label>
          ))}
        </section>

        <footer className="wf-a4-foot">
          <p>Prepared by WePrepare on {today}.</p>
          <p>Prepare hardest and rank at the top, and we'll help you land referrals at top MNCs. The offer letter you win yourself.</p>
        </footer>

        {pressed && (
          <div className="wf-zone">
            {/* The stamp comes down onto the sheet and lifts away; it leaves the imprint, and the welcome below it. */}
            <div className="wf-shadow" aria-hidden="true" />
            <div className="wf-tool" aria-hidden="true">
              <StampTool />
            </div>
            <div className="wf-stamp" role="status">
              <span className="wf-stamp-big">Onboarded</span>
              <span className="wf-stamp-small">{today} · WePrepare</span>
            </div>
            <p className="wf-welcome">Welcome to WePrepare</p>
          </div>
        )}
      </article>

      {/* The cross-check, then Go. */}
      <div className="wf-check" inert={pressed}>
        <label className="wf-check-box">
          <input type="checkbox" checked={checked} disabled={pressed} onChange={(e) => setChecked(e.target.checked)} />
          I've checked my details, and they're right.
        </label>
        <button type="button" onClick={go} disabled={!checked || pressed} className="bg-brand-gradient inline-flex h-11 items-center rounded-xl px-7 text-sm font-semibold text-white shadow-glow disabled:opacity-50">
          Go
        </button>
      </div>

      {stage === "promise" && (
        <div className="wf-bridge" role="status" aria-live="polite">
          {/* A ticket: the student tears off what they came in as, and keeps what they're here to be. */}
          <div className={`wf-ticket ${torn ? "wf-torn" : ""}`}>
            {/* The owner's words, read as where the student is and where they're heading, never as a status they
                already hold (24 Dec audit, A19, decided): solid letters, no "Arrived" later. */}
            <button type="button" className="wf-stub" onClick={() => setTorn(true)} disabled={torn} aria-label="Tear off Academically qualified">
              <span className="wf-ticket-label">Where you are</span>
              Academically
              <br />
              qualified
            </button>
            <div className="wf-ticket-main">
              <span className="wf-ticket-label">{torn ? "Your destination" : "Where you're heading"}</span>
              <span>Industry ready</span>
              {torn && <span className="wf-ticket-next">Your first interview is the next step.</span>}
            </div>
          </div>
          <p className="wf-tear-hint">{torn ? "" : "Tear off the stub"}</p>
          {/* Always laid out, so the promise above doesn't move when the choice appears. */}
          <div className={`wf-choice ${choice ? "wf-on" : ""}`} aria-hidden={!choice}>
            <p className="wf-choice-q">Your first interview is ready when you are.</p>
            <p className="wf-choice-d">10 minutes of practice, with hints on. You'll leave with notes on every answer.</p>
            <div className="wf-choice-buttons">
              <button type="button" onClick={onStart} disabled={!choice || starting} className="bg-brand-gradient inline-flex h-11 items-center rounded-xl px-7 text-sm font-semibold text-white shadow-glow disabled:opacity-50">
                {starting ? "Building your first interview…" : "Start my first interview"}
              </button>
              <button type="button" onClick={onHome} disabled={!choice || starting} className="h-11 rounded-xl px-4 text-sm text-ink-soft hover:text-ink disabled:opacity-50">
                Not now, take me home
              </button>
            </div>
            {notes}
          </div>
        </div>
      )}
    </>
  );
}
