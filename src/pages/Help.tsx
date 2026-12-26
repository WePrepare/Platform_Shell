/**
 * Help & feedback.
 *
 * The only way to report anything was the ⚑ on one question. A student who hit
 * a broken screen, a wrong mark or a confusing word had nowhere to say so.
 * Answers to the questions students actually ask first, the shortcuts, and a
 * "report a problem" that goes to the team's own list on Platform analysis, with
 * the page, the browser and the email they signed in with (2026-12-26: until then
 * it opened their email app, and a report that was never sent reached nobody).
 */
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import { ApiError, Icon, MOD_KEY, PageHeader, api } from "@ai/core";
import { startTour } from "@ai/m21";

import { MAX_REPORT_CHARS, PROBLEM_REPORTS } from "../lib/problemReports";
import { SHORTCUTS } from "../ui/Shortcuts";

/** Only for when the report could not be saved here. */
const TEAM_EMAIL = (import.meta.env.VITE_FEEDBACK_EMAIL as string | undefined)?.trim() || "weprepare.ai@gmail.com";

function Q({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group border-b border-line py-4 last:border-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 text-[0.9375rem] font-medium text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{q}</span>
        <Icon name="chevronDown" size={16} className="text-ink-faint transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink-soft">{children}</div>
    </details>
  );
}

export function Help() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "";
  const [kind, setKind] = useState("Something is broken");
  const [what, setWhat] = useState("");
  const [state, setState] = useState<"" | "sending" | "sent" | "failed">("");
  const [refused, setRefused] = useState("");

  const report = async () => {
    setState("sending");
    try {
      await api.post(PROBLEM_REPORTS, { kind, what, page: from, browser: navigator.userAgent });
      setWhat("");
      setState("sent");
    } catch (error) {
      // "Too many today" is an answer; anything else is a fault, and the email is the way round it.
      setRefused(error instanceof ApiError && error.status === 429 ? error.detail : "");
      setState("failed");
    }
  };
  const byEmail = `mailto:${TEAM_EMAIL}?subject=${encodeURIComponent(`WePrepare: ${kind}`)}&body=${encodeURIComponent(
    `${what}\n\nWhere: ${from || "(the page you were on)"}\nBrowser: ${navigator.userAgent}`,
  )}`;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Help & feedback" subtitle="Answers to the common questions, and a way to tell us what's wrong." />

      {/* M21: the tour, from the one page people open when they are lost. */}
      <div className="panel mt-6 flex flex-wrap items-center gap-3 p-4">
        <Icon name="compass" size={18} className="shrink-0 text-brand" />
        <p className="min-w-0 flex-1 text-sm text-ink-soft">
          <span className="font-medium text-ink">Not sure where something is?</span> Rovix can walk you
          through the platform again, a few pages at a time.
        </p>
        <button
          type="button"
          onClick={() => startTour("start")}
          className="h-9 rounded-lg bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          Take the tour
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Common questions" className="panel self-start px-6 py-2">
          <Q q="How are my answers marked?">
            <p>
              A separate evaluator reads each answer against the key points a strong answer covers.
              It never sees your name. Your notes show a band per answer — Strong, Partly there or
              Not yet — from how many of those points you reached.
            </p>
            <p>
              Numerical scores stay hidden until they agree with human markers. Every mark links to
              the sentences of yours it was based on.
            </p>
          </Q>
          <Q q="What do Correct, Partly correct and the other labels mean?">
            <p>Each is the interview's judgement of the whole conversation on one question, follow-ups included:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li><span className="font-medium text-ink">Correct</span> — what you said held up to the follow-ups.</li>
              <li><span className="font-medium text-ink">Partly correct</span> (or Mostly correct) — part of a strong answer was there; part was missing.</li>
              <li><span className="font-medium text-ink">Too vague</span> — the right terms, without explaining how it works.</li>
              <li><span className="font-medium text-ink">Incorrect</span> — an error stood after the interviewer pointed it out.</li>
              <li><span className="font-medium text-ink">Not backed up</span> — you claimed something but didn't show how you know.</li>
              <li><span className="font-medium text-ink">Not answered</span> — skipped, silence, or "I don't know".</li>
              <li><span className="font-medium text-ink">Not reached</span> — the interview ended before this question.</li>
              <li><span className="font-medium text-ink">Not judged</span> — the answer checker was unavailable at the time.</li>
            </ul>
          </Q>
          <Q q="Why is an answer &quot;not on my skill graph&quot;?">
            <p>
              Only questions a person has reviewed count on your skill graph. A newly written question, or one asked
              from the short backup list when nothing else fitted, is still judged in your notes, with what a strong
              answer covers. It just doesn't move the graph.
            </p>
          </Q>
          <Q q="Why did my skill graph not change?">
            <p>
              Two usual reasons: you haven't agreed to let your progress be remembered (check{" "}
              <Link to="/settings#privacy" className="font-medium text-brand">Settings</Link>), or the
              answers are still being marked — that takes about a minute after the interview ends.
            </p>
          </Q>
          <Q q="Where do I add my Groq key?">
            <p>
              Open <Link to="/settings#ai-key" className="font-medium text-brand">AI key settings</Link>
              {" "}to add or replace your key. A key alone cannot unlock a viva that still needs
              course material or approved questions.
            </p>
          </Q>
          <Q q="Can I speak my answers?">
            <p>
              If the mic is available, allow microphone access and check the transcript before
              sending. Chrome and Edge may send audio to Google or Microsoft for captions.
              When platform voice processing is enabled, recordings may also go to Groq
              for transcription. If speech recognition is unavailable, type your answer instead.
            </p>
          </Q>
          <Q q="What does the placement cell see?">
            <p>
              Two totals for the week across everyone on this installation — how many students
              practised and how many interviews there were. Never one student's answers or skill
              graph. They see one of your reports only if you share it.
            </p>
          </Q>
          <Q q="How do I delete my data?">
            <p>
              <Link to="/settings#privacy" className="font-medium text-brand">Settings → Your data</Link>.
              It lists everything that goes: your interviews and answers, their marks, your resumes,
              your skill graph and profile, and the rest. You type DELETE to confirm, and it can't be
              undone, so download your skill graph first if you want to keep it. Afterwards the page
              says which parts were deleted, and lets you try again for any that didn't answer.
            </p>
          </Q>
          <Q q="I paused and now there's no pause button.">
            <p>
              You get one pause per 15 minutes planned, up to five minutes each. Ending early is
              always fine and still gives you notes.
            </p>
          </Q>
        </section>

        <aside className="space-y-5">
          <section className="panel p-5">
            <h2 className="text-sm font-semibold text-ink">Report a problem</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-faint">
              Goes straight to the WePrepare team, with the page you came from, your browser and your email so we can
              write back.
            </p>
            <label className="mt-4 block text-xs font-medium text-ink-soft">
              What kind
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
              >
                <option>Something is broken</option>
                <option>A mark looks wrong</option>
                <option>Something is confusing</option>
                <option>An idea</option>
              </select>
            </label>
            <label className="mt-3 block text-xs font-medium text-ink-soft">
              What happened
              <textarea
                value={what}
                onChange={(e) => {
                  setWhat(e.target.value);
                  setState("");
                }}
                rows={4}
                maxLength={MAX_REPORT_CHARS}
                className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-brand"
              />
            </label>
            <button
              type="button"
              onClick={() => void report()}
              disabled={!what.trim() || state === "sending"}
              className="mt-3 inline-flex h-9 items-center rounded-lg bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
            >
              {state === "sending" ? "Sending…" : "Send to the team"}
            </button>
            {state === "sent" && (
              <p role="status" className="mt-2 text-sm text-ink-soft">
                Sent to the team. Thank you.
              </p>
            )}
            {state === "failed" && (
              <p role="alert" className="mt-2 text-sm text-ink-soft">
                {refused || (
                  <>
                    That didn't send. Try again, or{" "}
                    <a href={byEmail} className="font-medium text-brand underline-offset-4 hover:underline">
                      email it to us
                    </a>
                    .
                  </>
                )}
              </p>
            )}
            <p className="mt-3 text-xs text-ink-faint">
              A wrong mark? Open it from your notes — "How this answer was marked" has a dispute
              button that goes straight to the people who review marks.
            </p>
          </section>

          <section className="panel p-5">
            <h2 className="text-sm font-semibold text-ink">Keyboard shortcuts</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-soft">Search or jump</dt>
                <dd className="flex gap-1">
                  <span className="kbd">{MOD_KEY}</span>
                  <span className="kbd">K</span>
                </dd>
              </div>
              {SHORTCUTS.map((s) => (
                <div key={s.label} className="flex items-center justify-between gap-3">
                  <dt className="text-ink-soft">{s.label}</dt>
                  <dd className="flex gap-1">
                    {s.keys.map((k) => (
                      <span key={k} className="kbd">
                        {k}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
