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
  useEffect(() => {
    let alive = true;
    fetch("/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { code?: string } | null) => alive && setCode(body?.code ?? null))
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
      <OwnCode code={code} />
    </div>
  );
}
