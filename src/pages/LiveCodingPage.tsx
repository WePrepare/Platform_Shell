/**
 * `/code` — live coding (M07), inside the shell.
 *
 * The screen, its editor themes, the test panel and the interviewer card are M07's (`LiveCoding` in @ai/m07), the
 * same component the mock interview opens. What this page owns is the round: it asks M07's backend for a problem
 * (`/v1/coding`, proxied by noun like every other module), runs the student's code in that backend's sandbox and
 * sends the final answer to be scored. Hidden tests never reach the browser; the backend only counts them.
 *
 * A stand-in for M05's question bank: the backend ships problems of its own, and this page lists them. When M05
 * serves coding questions the list comes from there; nothing below changes but the source of the ids.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useSearchParams } from "react-router-dom";

import { Button, EmptyState, ErrorNote, PageHeader, ServiceDown, SkeletonRows, api, sessionHeaders, useRetryWhileDown, useSession } from "@ai/core";
import { LiveCoding, bufferKey, listProblems, openRemoteRound, type ProblemSummary, type RemoteRound, type SubmitResult } from "@ai/m07";

import { CodingDashboard } from "./CodingDashboard";
import { passed, readProgress, submission, type RecordEntry } from "../lib/codingProgress";
import { createPracticeStore, type Backing, type PracticeStore, type Remote } from "../lib/practiceStore";

/** M07 keeps a student's progress and drafts with their account (e2e 2026-12-20, finding 25). */
const CODING_REMOTE: Remote = {
  list: () => api.get<{ items?: Record<string, string> }>("/v1/coding/practice/state").then((r) => r.items ?? {}),
  put: (key, value) => api.put(`/v1/coding/practice/state/${encodeURIComponent(key)}`, { value }),
};

/** How long the page waits for M07's copy before opening on this browser's own. */
const PULL_WAIT_MS = 4000;

type Report = {
  total?: number;
  max?: number;
  /** null: that part was not measured, and is not in the total's maximum. */
  breakdown?: Record<string, number | null>;
  weights?: Record<string, number>;
  expected_complexity?: string;
  hints_used?: unknown[];
  /** Why "How you worked" has no mark: nothing was said to the interviewer. */
  process_note?: string;
  execution_unavailable?: boolean;
};

const PARTS: [string, string][] = [
  ["correctness", "Correctness"],
  ["efficiency", "Efficiency"],
  ["quality", "Code quality"],
  ["process", "How you worked"],
];

function Result({ result, onAgain }: { result: SubmitResult; onAgain: () => void }) {
  if (result.status === "compile_error") {
    return (
      <p className="panel mt-4 p-4 text-sm text-ink-soft" role="status">
        That did not compile, so nothing was scored. Fix it and submit again.
      </p>
    );
  }
  const r = (result.report ?? {}) as Report;
  return (
    <section className="panel mt-4 p-5" aria-label="Your result" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">{passed(result) ? "Solved · All tests passed" : "Your result"}</h2>
        <p className="text-2xl font-semibold tracking-tight text-ink" data-numeric>
          {r.total ?? 0}
          <span className="text-sm font-normal text-ink-faint"> / {r.max ?? 100}</span>
        </p>
      </div>
      {r.execution_unavailable && (
        <p className="mt-2 text-sm text-ink-soft">Your language could not be run here, so this was scored by reading the code.</p>
      )}
      <dl className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {PARTS.map(([key, label]) => (
          <div key={key} className="flex items-baseline justify-between border-t border-line pt-2 text-sm">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="text-ink" data-numeric>
              {r.breakdown?.[key] == null ? (
                <span className="text-ink-faint">Not measured</span>
              ) : (
                <>
                  {r.breakdown[key]} <span className="text-ink-faint">/ {r.weights?.[key] ?? "–"}</span>
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {r.process_note && r.breakdown?.process == null && <p className="mt-3 text-sm text-ink-soft">{r.process_note}</p>}
      {r.expected_complexity && <p className="mt-3 text-xs text-ink-faint">The expected solution is {r.expected_complexity}.</p>}
      <div className="mt-4">
        <Button onClick={onAgain}>Try another problem</Button>
      </div>
    </section>
  );
}

export function LiveCodingPage() {
  const session = useSession();
  const scope = "m07:practice:v1:" + (session ? session.role + ":" + encodeURIComponent(session.subject) : "guest");
  return <PracticePage key={scope} scope={scope} student={session?.role === "student"} />;
}

function PracticePage({ scope, student }: { scope: string; student: boolean }) {
  const [params, setParams] = useSearchParams();
  const problemId = params.get("problem");
  const [problems, setProblems] = useState<ProblemSummary[] | null>(null);
  const [error, setError] = useState("");
  const [volatile, setVolatile] = useState(false);
  const remote = student ? CODING_REMOTE : null;
  const storage = useMemo(() => {
    const fallback = new Map<string, string>();
    let unavailable = false;
    const local: Backing = {
      get(key) {
        if (fallback.has(key)) return fallback.get(key)!;
        try { return localStorage.getItem(scope + ":" + key); }
        catch { unavailable = true; return null; }
      },
      set(key, value) {
        try {
          localStorage.setItem(scope + ":" + key, value);
          fallback.delete(key);
        } catch {
          fallback.set(key, value);
          setVolatile(true);
          // With the account to keep it, a draft is not lost when this browser cannot store it.
          if (key !== "progress" && !remote) throw new Error("Draft storage unavailable");
        }
      },
      keys() {
        const found = new Set(fallback.keys());
        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key?.startsWith(scope + ":")) found.add(key.slice(scope.length + 1));
          }
        } catch { unavailable = true; }
        return [...found];
      },
      // A83: a key held in the Map is in memory only, so the draft's label says "Only in this tab".
      durable: (key) => !fallback.has(key),
    };
    return { ...createPracticeStore(local, remote), blocked: () => unavailable };
    // `remote` follows `student`, which is fixed for this page (it is keyed by scope).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);
  // A student's page opens on their account's copy; without an answer in a few seconds it opens on this
  // browser's and catches up when the answer comes.
  const [ready, setReady] = useState(!remote);
  const [away, setAway] = useState(false);
  const [progress, setProgress] = useState(() => readProgress(storage.getItem("progress")));
  const update = useCallback((id: string, patch: RecordEntry) => {
    const current = readProgress(storage.getItem("progress"));
    current[id] = { ...current[id], ...patch };
    storage.setItem("progress", JSON.stringify(current));
    setProgress(current);
  }, [storage]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === scope + ":progress") setProgress(readProgress(storage.getItem("progress")));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [scope, storage]);

  useEffect(() => {
    if (!remote) return;
    let alive = true;
    const finish = (ok: boolean) => {
      if (!alive) return;
      setAway(!ok);
      setProgress(readProgress(storage.getItem("progress")));
      setReady(true);
    };
    const slow = window.setTimeout(() => finish(false), PULL_WAIT_MS);
    storage.pull().then((ok) => {
      window.clearTimeout(slow);
      finish(ok);
    });
    return () => {
      alive = false;
      window.clearTimeout(slow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storage]);

  // The account's copy didn't answer on open: ask again on the outage schedule, and the line goes when it does
  // (24 Dec audit, A44; Codex CX36: "away" used to follow the first pull for the whole visit). Sends what this
  // browser kept, too: `pull` sends every pending key.
  useRetryWhileDown(
    () => storage.pull().then((ok) => {
      if (ok) {
        setAway(false);
        setProgress(readProgress(storage.getItem("progress")));
      }
      return ok;
    }),
    away,
  );

  // The problem list is a read, so when M07 doesn't answer it is tried again by itself (24 Dec audit, A44).
  const alive = useRef(true);
  // Set on every mount: React's StrictMode mounts twice in development, and a flag only ever cleared left the
  // page ignoring its own answers (found on the 24 Dec walk).
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const loadProblems = useCallback(() => listProblems().then(
    (items) => { if (alive.current) { setProblems(items); setError(""); } return true; },
    (e: Error) => { if (alive.current) setError(e.message); return false; },
  ), []);
  useEffect(() => { void loadProblems(); }, [loadProblems]);

  function choose(id?: string) {
    const next = new URLSearchParams(params);
    if (id) next.set("problem", id);
    else next.delete("problem");
    setParams(next);
  }
  const chosen = problems?.find(p => p.id === problemId);
  const toggle = (id: string) => update(id, { saved: !progress[id]?.saved });
  return (
    <>
      <PageHeader
        eyebrow="Practise"
        title="Live coding"
        subtitle={chosen?.title ?? (remote
          ? "Your progress and drafts are kept with your account, on any computer you sign in on."
          : "Your progress and drafts are saved in this browser.")}
        actions={problemId ? <Button variant="secondary" onClick={() => choose()}>Problem bank</Button> : undefined}
      />
      {/* A83 (Codex CX36): this used to be hidden for students, as if the account always had the copy. */}
      {(volatile || storage.blocked()) && (!remote || away) ? <p role="alert" className="mt-2 text-sm text-ink">This browser can't store your work{remote ? " and your account didn't answer" : ""}, so progress and drafts are only in this tab. Copy your code before you leave.</p>
        : away ? <p role="status" className="mt-2 text-sm text-ink-soft">Kept in this browser for now: your account's copy didn't answer. It catches up by itself.</p>
        : null}
      {error ? (
        // A44: the one outage pattern, never a red box with "(503)".
        <ServiceDown
          className="mt-6"
          feature="Live coding"
          stillWorks="Your drafts and progress are kept. Mock interviews and the rest of WePrepare work as usual."
          action={<Link to="/mock" className="font-medium text-ink underline-offset-4 hover:underline">Practise in a mock interview</Link>}
          onRetry={loadProblems}
        />
      ) : !problems || !ready ? <SkeletonRows label={ready ? "Loading problems" : "Loading your practice"} rows={4} className="mt-6" />
        : !problems.length ? <EmptyState title="No problems yet">The coding service has no problems to set.</EmptyState>
        : !problemId ? <CodingDashboard problems={problems} progress={progress} toggle={toggle} open={choose} />
        : !chosen ? <EmptyState title="Problem unavailable">Return to the problem bank to choose another exercise.</EmptyState>
        : <PracticeRound key={chosen.id} problem={chosen} entry={progress[chosen.id]} storage={storage}
            update={update} back={() => choose()} toggle={() => toggle(chosen.id)} />}
    </>
  );
}

function PracticeRound({ problem, entry, storage, update, back, toggle }: {
  problem: ProblemSummary;
  entry?: RecordEntry;
  storage: PracticeStore;
  update: (id: string, patch: RecordEntry) => void;
  back: () => void;
  toggle: () => void;
}) {
  const [round, setRound] = useState<RemoteRound | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [result]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [initialLanguage] = useState(entry?.language ?? "python");
  const id = problem.id;
  // A83: leaving the round while the draft is only in this tab asks first (closing the tab is M07's guard).
  const [language, setLanguage] = useState(initialLanguage);
  const draft = bufferKey(id, language);
  const [onlyHere, setOnlyHere] = useState(false);
  useEffect(() => {
    const read = () => setOnlyHere(storage.where(draft) === "tab");
    read();
    return storage.subscribe(read);
  }, [storage, draft]);
  const blocker = useBlocker(({ currentLocation: from, nextLocation: to }) =>
    onlyHere && (from.pathname !== to.pathname || from.search !== to.search));
  useEffect(() => {
    let alive = true;
    const headers = sessionHeaders();
    const signedIn: typeof fetch = (input, init) =>
      fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...headers } });
    openRemoteRound("", id, initialLanguage, signedIn)
      .then(r => {
        if (!alive) return;
        setRound(r);
        update(id, { opened: Date.now(), language: initialLanguage });
      })
      .catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [id, initialLanguage, update]);

  return (
    <>
      {blocker.state === "blocked" && (
        <div role="alertdialog" aria-labelledby="leave-round" className="panel mt-3 flex flex-wrap items-center gap-3 p-3 text-sm">
          <span id="leave-round" className="min-w-0 flex-1 text-ink">Your code is only in this tab. Copy it first, or leave anyway.</span>
          <Button autoFocus onClick={() => blocker.reset()}>Stay</Button>
          <Button variant="secondary" onClick={() => blocker.proceed()}>Leave anyway</Button>
        </div>
      )}
      {error && <ErrorNote message={error} />}
      {!round && !error && <SkeletonRows label="Starting your round" rows={3} className="mt-6" />}
      {round && (
        <>
          <div className="my-3 flex items-center justify-between gap-3 text-sm text-ink-soft">
            <span>{problem.topic} · {problem.difficulty}</span>
            <button aria-pressed={!!entry?.saved} className="font-medium text-ink underline underline-offset-4" onClick={toggle}>
              {entry?.saved ? "Remove from revision" : "Save for revision"}
            </button>
          </div>
          <LiveCoding
            request={round.request}
            judge={round.judge}
            onSay={round.say}
            storage={storage}
            onEvent={event => {
              if (event.kind === "language") {
                update(id, { language: event.language });
                setLanguage(event.language);
              }
              if (event.kind === "run" || event.kind === "compile_error") update(id, { attempted: true });
            }}
            onSubmit={({ language, code }) => {
              if (busy) return;
              setBusy(true);
              setError("");
              round.submit(language, code).then(outcome => {
                update(id, { ...submission(outcome), language });
                setResult(outcome);
              }).catch((e: Error) => setError(e.message)).finally(() => setBusy(false));
            }}
          />
          {busy && <p role="status">Checking your submission…</p>}
          {/* The result lands under the editor and the tests, below the fold on a laptop: bring it into view. */}
          {result && <div ref={resultRef} className="scroll-mb-6"><Result result={result} onAgain={back} /></div>}
        </>
      )}
    </>
  );
}
