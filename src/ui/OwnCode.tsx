/**
 * The student's own sign-in code (server/auth.ts, 25 Dec 2026): the invite code they came with, or
 * the one the door gave their email after an emailed sign-in. It exists only while invite codes work.
 */
import { useEffect, useState } from "react";
import { Icon } from "@ai/core";

/** The code with a button that copies it. */
export function OwnCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-lg border border-line bg-surface-sunken px-3 py-2 font-mono text-[0.9375rem] tracking-[0.15em] text-ink">
        {code}
      </span>
      <button
        type="button"
        onClick={() => {
          // Refused (no permission, or not https): the code is on screen to read.
          navigator.clipboard?.writeText(code).then(() => setCopied(true), () => undefined);
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm text-ink hover:border-line-strong"
      >
        <Icon name={copied ? "check" : "copy"} size={15} /> <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
}

/** Settings, under Account. Nothing when this student has no code. */
export function OwnCodeSettings() {
  const [code, setCode] = useState<string | null>(null);
  const [replaceable, setReplaceable] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const replace = () => {
    setBusy(true);
    setProblem("");
    fetch("/auth/code/new", { method: "POST" })
      .then(async (r) => {
        const body = (await r.json()) as { code?: string; detail?: string };
        if (!r.ok || !body.code) throw new Error(body.detail);
        setCode(body.code);
      })
      .catch(() => setProblem("We couldn't replace your code. Try again."))
      .finally(() => setBusy(false));
  };
  useEffect(() => {
    let alive = true;
    fetch("/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { code?: string; codeReplaceable?: boolean } | null) => {
        if (!alive) return;
        setCode(body?.code ?? null);
        setReplaceable(!!body?.codeReplaceable);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!code) return null;
  return (
    <div className="mb-6">
      <p className="text-sm font-medium text-ink">Your sign-in code</p>
      <p className="mb-2 mt-0.5 text-xs leading-relaxed text-ink-faint">
        Enter it with your email as the invite code, and you won't wait for an email. It works for your email only, so keep it to yourself.
      </p>
      {/* keyed by the code, so "Copied" does not stay on a new one */}
      <OwnCode key={code} code={code} />
      {replaceable && (
        <button type="button" disabled={busy} onClick={replace} className="mt-2 text-xs text-ink-faint underline underline-offset-2 hover:text-ink">
          Get a new code (the old one stops working)
        </button>
      )}
      {problem && <p role="alert" className="mt-1 text-xs text-ink">{problem}</p>}
    </div>
  );
}
