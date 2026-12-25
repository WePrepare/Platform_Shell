/**
 * Sign in — the DEV half of PLATFORM_TODO §1's login screen.
 *
 * The screen is the shell's because the shell owns the origin and mounts every
 * module; a login inside a module would be the nineteenth copy. What it sets is
 * `@ai/core`'s session (v0.12.0), which every mounted module reads and which
 * writes the identity headers every request carries.
 *
 * 2026-10-04 — a student signs in with their college email (lib/account.ts):
 * the id is derived from it, so the same email is the same student on any
 * browser. Until then the screen was a picker that offered Administrator and
 * Placement officer to anyone, which undercut the privacy story every other
 * screen tells. Staff identities are still here — a demo needs them — but only
 * behind `/signin?staff` (or a `?as=` link), never on the student's way in.
 *
 * Still not authentication, and the staff view says so. When a real provider
 * lands (the master plan recommends college SSO), it feeds `signIn` a verified
 * subject and this screen loses its form, not its job.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import {
  Icon,
  ROLE_LABEL,
  SEEDED_CANDIDATE_ID,
  signIn,
  useSession,
  type IconName,
  type Session,
} from "@ai/core";

import { Landing } from "./Landing";
import { OwnCode } from "../ui/OwnCode";
import { PreviewNote } from "../ui/PreviewNote";
import { markGuestVisit } from "../lib/guest";
import { signInRanOut, signedInAgain } from "../lib/watchSignIn";
import { firstName, looksLikeEmail, normaliseEmail, readEmail, subjectForEmail, writeEmail } from "../lib/account";

interface StaffChoice {
  session: () => Session;
  title: string;
  icon: IconName;
  shows: string;
}

const STAFF: StaffChoice[] = [
  {
    session: () => ({ role: "placement_officer", subject: "placement-officer-1", name: "Placement cell" }),
    title: "Placement officer",
    icon: "building",
    shows: "The review queue and company curation. Cohort figures, never one student's record.",
  },
  {
    session: () => ({ role: "reviewer", subject: "reviewer-1", name: "Question reviewer" }),
    title: "Question reviewer",
    icon: "shield",
    shows: "Drafted questions awaiting a decision. Questions only, never a student's record.",
  },
  {
    session: () => ({ role: "admin", subject: "admin-1", name: "Operations" }),
    title: "Administrator",
    icon: "shield",
    shows: "Disputes, raters, the outboxes and the evaluation bench.",
  },
  {
    session: () => ({ role: "student", subject: crypto.randomUUID(), name: "New student" }),
    title: "A brand-new student",
    icon: "sparkles",
    shows: "Nothing measured yet — the cold start, including the welcome step.",
  },
];

/** "varun.audit23@example.com" -> "v…@example.com" (A10): which inbox, without the whole address on screen. */
function maskEmail(email: string): string {
  const [user = "", domain = ""] = email.trim().split("@");
  return domain ? `${user.slice(0, 1)}…@${domain}` : email.trim();
}

export function SignIn() {
  const current = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const staffMode = params.has("staff");
  const [email, setEmail] = useState(() => readEmail() ?? "");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 2026-11-22 (good_and_bads #14): with AUTH_MODE=email the shell proves the
  // address with a code before anyone is signed in (server/auth.ts), and the
  // identity every module sees comes from its cookie. Demo mode is as before.
  // "unavailable": the door did not answer as the door. Fail CLOSED: until
  // 2026-12-05 anything but a clean answer fell back to demo mode, so a
  // misconfigured server - or the static build, which has no door at all -
  // offered every visitor the admin identity (Deployment_Analysis FINDINGS B2).
  const [mode, setMode] = useState<"demo" | "email" | "unavailable" | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  // 2026-12-21: a closed test may hand out invite codes (server/auth.ts). The door only says a test
  // is on; the code field then takes the code the team gave, with no emailed code needed first.
  const [testing, setTesting] = useState(false);
  // Brought here because the 12-hour sign-in ran out, not by signing out.
  const [ranOut] = useState(signInRanOut);
  // The first emailed sign-in gives this email a code of its own (server/auth.ts). Shown here once; then it is in Settings.
  // The app starts on Continue: a session set earlier would replace this page, and the code with it.
  const [given, setGiven] = useState<{ code: string; session: Session } | null>(null);
  const givenPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    // Shorter than the form it replaces: without this its heading sat under the top bar.
    if (given) givenPanel.current?.scrollIntoView({ block: "center" });
  }, [given]);
  // The door says when anyone may look around without an email (server/auth.ts, AUTH_GUEST).
  const [guestOffered, setGuestOffered] = useState(false);
  // A10 (24 Dec audit): say where the code went, put the cursor in the code box, and offer a resend after the
  // server's 30 s. Before, the code box appeared with no word that anything had been sent.
  const [resendIn, setResendIn] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!codeSent) return;
    codeBox.current?.focus();
  }, [codeSent]);
  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((left) => left - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);
  useEffect(() => {
    let alive = true;
    fetch("/auth/me")
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? r.json() : null))
      .then((body: { mode?: string; testing?: boolean; guest?: boolean } | null) => {
        if (!alive) return;
        setMode(body?.mode === "email" ? "email" : body?.mode === "demo" ? "demo" : "unavailable");
        setTesting(body?.mode === "email" && body.testing === true);
        setGuestOffered(body?.mode === "email" && body.guest === true);
      })
      .catch(() => alive && setMode("unavailable"));
    return () => {
      alive = false;
    };
  }, []);
  const proving = mode === "email";
  // Demo conveniences (the demo student, the staff identities, sign-in by email
  // alone) exist only when the door SAYS demo - never while it is loading or down.
  const demo = mode === "demo";
  // A typed invite code goes straight to the check; otherwise the first step asks for an emailed code.
  const typedTestCode = proving && testing && code.trim() !== "";
  const checking = codeSent || typedTestCode;
  const codeReady = testing ? code.trim().length >= 6 : code.length === 6;

  // Back to where the student was headed, or Today.
  const from = (location.state as { from?: string } | null)?.from;
  const go = (session: Session, emailUsed: string | null = null) => {
    writeEmail(emailUsed);
    signedInAgain();
    signIn(session);
    navigate(from && from !== "/signin" ? from : "/", { replace: true });
  };

  const submit = async () => {
    if (!looksLikeEmail(email)) {
      setError("That doesn't look like an email address.");
      return;
    }
    if (!proving && !demo) {
      setError("Sign-in is unavailable right now. Try again in a minute.");
      return;
    }
    setBusy(true);
    setError(null);
    if (proving) {
      await proveEmail();
      return;
    }
    try {
      const subject = await subjectForEmail(email);
      const display = name.trim() || firstName(normaliseEmail(email).split("@")[0]!.replace(/[._-]+/g, " ")) || undefined;
      go({ role: "student", subject, name: display }, email);
    } catch {
      setError("We couldn't sign you in on this browser. Try a current Chrome, Edge or Firefox, from WePrepare's secure (https) address.");
      setBusy(false);
    }
  };

  /** Email mode: send a code, then check it. The session comes back from the
   *  server, which also set the cookie the proxy reads. */
  const proveEmail = async () => {
    const post = (path: string, body: unknown) =>
      fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try {
      if (!checking) {
        const sent = await post("/auth/code", { email });
        if (!sent.ok) throw new Error(((await sent.json()) as { detail?: string }).detail ?? "The code could not be sent.");
        setCodeSent(true);
        setResendIn(30);
        setBusy(false);
        return;
      }
      const checked = await post("/auth/verify", { email, code: code.trim() });
      const body = (await checked.json()) as { detail?: string; code?: string; session?: { role: Session["role"]; subject: string } };
      if (!checked.ok || !body.session) throw new Error(body.detail ?? "That code isn't right.");
      const display = name.trim() || firstName(normaliseEmail(email).split("@")[0]!.replace(/[._-]+/g, " ")) || undefined;
      const session: Session = { role: body.session.role, subject: body.session.subject, name: display };
      if (body.code) {
        setGiven({ code: body.code, session });
        return;
      }
      go(session, email);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
      setBusy(false);
    }
  };

  const exploreAsGuest = async () => {
    setBusy(true);
    setError(null);
    try {
      const entered = await fetch("/auth/guest", { method: "POST" });
      const body = (await entered.json()) as { session?: { role: Session["role"]; subject: string } };
      if (!entered.ok || !body.session) throw new Error();
      markGuestVisit(body.session.subject);
      go({ role: body.session.role, subject: body.session.subject, name: "Guest" });
    } catch {
      setError("We couldn't start a guest visit just now. Try again in a minute.");
      setBusy(false);
    }
  };

  const brand = (
    <div className="flex items-center gap-3">
      <img src="/logo.png" alt="" aria-hidden className="logo-themed h-11 w-auto" />
      <span>
        <span className="brand-name block text-lg font-semibold tracking-tight text-ink">WePrepare<span className="text-brand">.</span></span>
        <span className="block text-xs text-ink-faint">Interview practice for campus placements</span>
      </span>
    </div>
  );

  const intro = (
    <>
      <h1 className="text-title font-semibold text-ink lg:text-display">
        {current ? "Switch account" : (
          <>
            Practise for <span className="text-gradient">placements</span>
          </>
        )}
      </h1>
      <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-ink-soft lg:text-lg">
        Mock interviews that follow up like a real panel, and a skill graph that shows what you
        know.
      </p>
      {current && (
        <p className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-ink-soft">
          <Icon name="checkCircle" size={15} className="shrink-0 text-confirmed" />
          <span className="truncate">
            Signed in as <span className="font-medium text-ink">{current.name ?? ROLE_LABEL[current.role]}</span>
          </span>
        </p>
      )}
    </>
  );

  const signInBlock = given ? (
    <section ref={givenPanel} className="panel space-y-4 p-6" aria-labelledby="own-code-heading">
      <div role="status">
        <h2 id="own-code-heading" className="text-lg font-semibold text-ink">You're in. Here is your own code</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">
          Next time, enter it with your email as the invite code and you won't wait for an email. It works for{" "}
          <span className="font-medium text-ink">{maskEmail(email)}</span> only, so keep it to yourself.
        </p>
      </div>
      <OwnCode code={given.code} />
      <button
        type="button"
        autoFocus
        onClick={() => go(given.session, email)}
        className="bg-brand-gradient flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white shadow-glow"
      >
        Continue
        <Icon name="arrowRight" size={16} />
      </button>
      <p className="text-xs text-ink-faint">You can find it again in Settings, under Account.</p>
    </section>
  ) : (
    <>
      <PreviewNote className="mb-4" />
      {ranOut && (
        <p role="status" className="mb-4 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink">
          Your sign-in ended. It lasts 12 hours. Sign in again to carry on; everything you did is saved.
        </p>
      )}
      <form
        className="panel space-y-4 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {proving && codeSent ? (
          <p role="status" className="text-sm text-ink">
            We sent a 6-digit code to <span className="font-medium">{maskEmail(email)}</span>.{" "}
            <button
              type="button"
              className="font-medium text-brand underline-offset-2 hover:underline"
              onClick={() => {
                setCodeSent(false);
                setCode("");
                setError(null);
              }}
            >
              Change
            </button>
          </p>
        ) : (
          <>
        <label className="block text-sm font-medium text-ink">
          Email
          <span className="mt-0.5 block text-xs font-normal text-ink-faint">{proving ? "Use one you can open. It is how your interviews find you on any device." : "The same email brings back your interviews on any device."}</span>
          <input
            id="signin-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 text-[0.9375rem] text-ink outline-none focus:border-brand"
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          Your name <span className="font-normal text-ink-faint">(optional)</span>
          <input
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="What should we call you?"
            className="mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 text-[0.9375rem] text-ink outline-none focus:border-brand"
          />
        </label>
        {proving && testing && !codeSent && (
          <label className="block text-sm font-medium text-ink">
            Invite code <span className="font-normal text-ink-faint">(if you have one)</span>
            <span className="mt-0.5 block text-xs font-normal text-ink-faint">From the WePrepare team, or your own from Settings. Without one, leave this empty and we'll email you a code.</span>
            <input
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="WP-XXXX-XXXX"
              className="mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 font-mono text-[0.9375rem] tracking-[0.15em] text-ink outline-none focus:border-brand"
            />
          </label>
        )}
          </>
        )}
        {proving && codeSent && (
          <label className="block text-sm font-medium text-ink">
            Six-digit sign-in code
            <input
              ref={codeBox}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              placeholder="6 digits"
              className="mt-1.5 h-11 w-full rounded-lg border border-line bg-surface px-3 font-mono text-[0.9375rem] tracking-[0.3em] text-ink outline-none focus:border-brand"
            />
          </label>
        )}
        {mode === "unavailable" && !error && (
          <p role="alert" className="text-sm text-contested">
            Sign-in is unavailable right now: the server that checks who you are isn&rsquo;t
            answering. Try again in a minute.
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-contested">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !email.trim() || (!proving && !demo) || (proving && checking && !codeReady)}
          className="bg-brand-gradient flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white shadow-glow disabled:opacity-50"
        >
          {busy ? "Signing in…" : proving && !checking ? "Email me a sign-in code" : "Continue"}
          <Icon name="arrowRight" size={16} />
        </button>
        <p className="text-xs leading-relaxed text-ink-faint">
          {proving && testing && !codeSent
            ? "An invite code belongs to the first email that uses it, so keep yours to yourself."
            : proving
              ? "Each code works once, for ten minutes. If it doesn't arrive, check your spam folder."
              : "The same email brings back your interviews and skill graph on any device."}
          {proving && codeSent && (
            <>
              {" "}
              {resendIn > 0 ? (
                <span data-numeric>You can ask for another in {resendIn} s.</span>
              ) : (
                <button
                  type="button"
                  className="font-medium text-brand underline-offset-2 hover:underline"
                  onClick={async () => {
                    setError(null);
                    const again = await fetch("/auth/code", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ email }),
                    });
                    if (again.ok) setResendIn(30);
                    else setError(((await again.json()) as { detail?: string }).detail ?? "The code could not be sent.");
                  }}
                >
                  Send another code
                </button>
              )}
            </>
          )}
        </p>
      </form>

      {guestOffered && !current && (
      <button
        type="button"
        disabled={busy}
        onClick={() => void exploreAsGuest()}
        className="mt-4 flex w-full items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-left text-sm text-ink-soft hover:border-brand-line hover:text-ink disabled:opacity-50"
      >
        <Icon name="student" size={18} className="shrink-0 text-brand" />
        <span className="flex-1">
          <span className="font-medium text-ink">Explore as guest</span>
          <span className="block text-xs text-ink-faint">
            No email needed. You start fresh, and signing out leaves this visit behind.
          </span>
        </span>
        <Icon name="arrowRight" size={15} />
      </button>
      )}

      {demo && (
      <button
        type="button"
        onClick={() => go({ role: "student", subject: SEEDED_CANDIDATE_ID, name: "Demo student" })}
        className="mt-4 flex w-full items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-left text-sm text-ink-soft hover:border-brand-line hover:text-ink"
      >
        <Icon name="student" size={18} className="shrink-0 text-brand" />
        <span className="flex-1">
          <span className="font-medium text-ink">Look around first</span>
          <span className="block text-xs text-ink-faint">
            As a demo student who already has a resume, interviews and a skill graph.
          </span>
        </span>
        <Icon name="arrowRight" size={15} />
      </button>
      )}

      {staffMode && demo && (
        <section className="mt-10 border-t border-line pt-6" aria-labelledby="staff-heading">
          <h2 id="staff-heading" className="text-sm font-semibold text-ink">
            Staff and demo identities
          </h2>
          <div className="mt-3 space-y-2">
            {STAFF.map((choice) => (
              <button
                key={choice.title}
                type="button"
                onClick={() => go(choice.session())}
                className="panel flex w-full items-start gap-3 p-4 text-left hover:border-brand-line"
              >
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                  <Icon name={choice.icon} size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">{choice.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">{choice.shows}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-ink-faint">
            <Icon name="info" size={14} className="mt-0.5 shrink-0" />
            <span>
              Development sign-in: the backends trust these identities only under{" "}
              <code className="font-mono">AI_AUTH_MODE=dev</code>. College SSO replaces this
              screen, not the modules.
            </span>
          </p>
        </section>
      )}

      {!staffMode && !current && demo && <StaffLink className="mt-6 !text-left" />}
    </>
  );

  if (current) {
    return (
      <div className="py-4">
        <div className="mx-auto w-full max-w-md">
          {brand}
          <div className="mt-10">{intro}</div>
          <div className="mt-7">{signInBlock}</div>
        </div>
      </div>
    );
  }

  // Signed out: the landing, with this same form beside the product.
  return <Landing signInBlock={signInBlock} />;
}

function StaffLink({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-xs text-ink-faint ${className}`}>
      Placement cell?{" "}
      <Link to="/signin?staff" className="font-medium text-ink-soft hover:text-ink">
        Staff sign-in
      </Link>
    </p>
  );
}
