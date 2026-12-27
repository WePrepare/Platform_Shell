/**
 * "Report a problem", the one form behind both ways in: Help, and the red bar on every page (BugBar.tsx).
 * It goes to the team's own list on Platform analysis, and an admin's Rovix says a new one came in.
 */
import { useState } from "react";

import { ApiError, api, useSession } from "@ai/core";

import { MAX_REPORT_CHARS, PROBLEM_REPORTS } from "../lib/problemReports";

/** For when a report can't be saved here: the send failed, or nobody is signed in to have sent it. */
const TEAM_EMAIL = (import.meta.env.VITE_FEEDBACK_EMAIL as string | undefined)?.trim() || "weprepare.ai@gmail.com";

const FIELD = "mt-1.5 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand";
const SEND =
  "mt-3 inline-flex h-9 items-center rounded-lg bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50";

export function ReportForm({ page, autoFocus = false }: { page: string; autoFocus?: boolean }) {
  const session = useSession();
  const [kind, setKind] = useState("Something is broken");
  const [what, setWhat] = useState("");
  const [state, setState] = useState<"" | "sending" | "sent" | "failed">("");
  const [refused, setRefused] = useState("");

  const report = async () => {
    setState("sending");
    try {
      await api.post(PROBLEM_REPORTS, { kind, what, page, browser: navigator.userAgent });
      setWhat("");
      setState("sent");
    } catch (error) {
      // "Too many today" is an answer; anything else is a fault, and the email is the way round it.
      setRefused(error instanceof ApiError && error.status === 429 ? error.detail : "");
      setState("failed");
    }
  };
  const byEmail = `mailto:${TEAM_EMAIL}?subject=${encodeURIComponent(`WePrepare: ${kind}`)}&body=${encodeURIComponent(
    `${what}\n\nWhere: ${page || "(the page you were on)"}\nBrowser: ${navigator.userAgent}`,
  )}`;

  return (
    <>
      <label className="mt-4 block text-xs font-medium text-ink-soft">
        What kind
        <select value={kind} onChange={(e) => setKind(e.target.value)} className={`${FIELD} h-10`}>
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
          autoFocus={autoFocus}
          onChange={(e) => {
            setWhat(e.target.value);
            setState("");
          }}
          rows={4}
          maxLength={MAX_REPORT_CHARS}
          className={`${FIELD} py-2`}
        />
      </label>
      {session ? (
        <button
          type="button"
          onClick={() => void report()}
          disabled={!what.trim() || state === "sending"}
          className={SEND}
        >
          {state === "sending" ? "Sending…" : "Send to the team"}
        </button>
      ) : (
        <>
          <a href={byEmail} className={SEND}>
            Email it to the team
          </a>
          <p className="mt-2 text-xs text-ink-faint">You're not signed in, so this opens your email, to {TEAM_EMAIL}.</p>
        </>
      )}
      {state === "sent" && (
        <p role="status" className="mt-2 text-sm font-medium text-ink">
          Sent. The developers have got it, thank you.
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
    </>
  );
}
