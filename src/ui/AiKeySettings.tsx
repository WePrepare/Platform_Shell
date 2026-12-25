/**
 * "Your AI key" in Settings (2026-12-17).
 *
 * The platform can run each student's interviews on that student's own free Groq key. This is
 * where they add it, see that it works, replace it or take it away. M04 asks Groq about the key
 * before it keeps it, so "Saved" here means "Groq accepts it", not "we stored some text".
 *
 * A saved key is never shown again: M04 sends back its last four characters and nothing more.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { ErrorNote, Icon, SkeletonRows, instant } from "@ai/core";

import { keyProblem, useAiKey, useRemoveAiKey, useSaveAiKey } from "../lib/aiKey";
import { cleanKey, keyNotice } from "../lib/aiKeyState";

const primary =
  "h-9 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50";
const secondary =
  "h-9 rounded-lg border border-line px-3.5 text-sm text-ink hover:border-line-strong disabled:opacity-50";

function Steps() {
  return (
    <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-soft marker:text-ink-faint">
      <li>
        Open{" "}
        <a
          href="https://console.groq.com/keys"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-medium text-brand"
        >
          console.groq.com/keys <Icon name="externalLink" size={13} />
        </a>{" "}
        and sign in. The free plan is enough.
      </li>
      <li>Press Create API Key and name it WePrepare.</li>
      <li>Copy the key and paste it here. Groq shows it only once.</li>
    </ol>
  );
}

export function AiKeySettings({ candidate }: { candidate: string }) {
  const key = useAiKey(candidate);
  const save = useSaveAiKey(candidate);
  const remove = useRemoveAiKey(candidate);
  const [pasted, setPasted] = useState("");
  const [replacing, setReplacing] = useState(false);

  if (key.isLoading) return <SkeletonRows label="Loading your key" rows={2} />;
  if (key.isError || !key.data) {
    return (
      <ErrorNote
        message="Your key could not be looked up."
        detail="The profile service did not answer. Nothing was changed."
        onRetry={() => void key.refetch()}
      />
    );
  }

  const state = key.data;
  const entering = !state.saved || replacing;
  const busy = save.isPending || remove.isPending;
  const failed = save.error ?? remove.error;
  const notice = state.saved ? keyNotice(state) : null;

  const submit = () => {
    remove.reset();
    save.mutate(cleanKey(pasted), {
      onSuccess: () => {
        setPasted("");
        setReplacing(false);
      },
    });
  };

  return (
    <div className="space-y-4">
      {state.saved && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
              {!notice && <Icon name="check" size={15} className="text-confirmed" />}
              Groq key ending in {state.last4}
            </p>
            {state.saved_at && (
              <p className="mt-0.5 text-xs text-ink-faint">
                Added{" "}
                {instant(state.saved_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}
              </p>
            )}
          </div>
          {!replacing && (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => setReplacing(true)} className={secondary}>
                Replace
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  save.reset();
                  remove.mutate();
                }}
                className={secondary}
              >
                {remove.isPending ? "Removing…" : "Remove"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Most come here from Today's button (26 Dec 2026): say it worked, and where to go. */}
      {save.isSuccess && state.saved && !notice && !replacing && (
        <p role="status" className="text-sm text-ink-soft">
          Groq accepted it.{" "}
          <Link to="/" className="font-medium text-brand hover:underline">
            Back to Today
          </Link>
        </p>
      )}

      {notice && !replacing && (
        <p className={`text-sm ${notice.tone === "stop" ? "text-contested" : "text-ink-soft"}`}>
          <span className="font-medium">{notice.title}.</span> {notice.body}
        </p>
      )}

      {entering && (
        <>
          <Steps />
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (cleanKey(pasted) && !busy) submit();
            }}
          >
            <label className="block text-xs font-medium text-ink-soft">
              Groq key
              {/* Dotted out by CSS, not type="password": a password field makes the browser offer to
                  save it, and fill the sign-in password into it. */}
              <input
                value={pasted}
                onChange={(event) => setPasted(event.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="gsk_…"
                aria-invalid={save.isError || undefined}
                aria-describedby={failed ? "ai-key-problem" : undefined}
                className={`mt-1.5 block h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand ${
                  pasted ? "[-webkit-text-security:disc]" : ""
                }`}
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={busy || !cleanKey(pasted)} className={primary}>
                {save.isPending ? "Checking with Groq…" : "Save key"}
              </button>
              {replacing && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setReplacing(false);
                    setPasted("");
                    save.reset();
                  }}
                  className={secondary}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </>
      )}

      {failed && (
        <p id="ai-key-problem" role="alert" className="text-sm text-contested">
          {keyProblem(failed)}
        </p>
      )}

      <p className="text-xs leading-relaxed text-ink-faint">
        Kept encrypted, and used only for your own work here. No screen shows it again. Remove it and it stops being
        used within a minute.
      </p>
    </div>
  );
}
