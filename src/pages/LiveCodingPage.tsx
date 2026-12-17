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
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Button, EmptyState, ErrorNote, PageHeader, SkeletonRows, sessionHeaders } from "@ai/core";
import { LiveCoding, listProblems, openRemoteRound, type ProblemSummary, type RemoteRound, type SubmitResult } from "@ai/m07";

type Report = {
  total?: number;
  max?: number;
  breakdown?: Record<string, number>;
  weights?: Record<string, number>;
  expected_complexity?: string;
  hints_used?: unknown[];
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
        <h2 className="text-base font-semibold text-ink">Your result</h2>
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
              {r.breakdown?.[key] ?? 0} <span className="text-ink-faint">/ {r.weights?.[key] ?? "–"}</span>
            </dd>
          </div>
        ))}
      </dl>
      {r.expected_complexity && <p className="mt-3 text-xs text-ink-faint">The expected solution is {r.expected_complexity}.</p>}
      <div className="mt-4">
        <Button onClick={onAgain}>Try another problem</Button>
      </div>
    </section>
  );
}

export function LiveCodingPage() {
  const [params, setParams] = useSearchParams();
  const problemId = params.get("problem");
  const [problems, setProblems] = useState<ProblemSummary[] | null>(null);
  const [company, setCompany] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [topic, setTopic] = useState("");
  const topics = useMemo(() => [...new Set(problems?.flatMap(p => p.topic ? [p.topic] : []))].sort(), [problems]);
  const filtered = Boolean(company || difficulty || topic);
  function clearFilters() {
    setCompany("");
    setDifficulty("");
    setTopic("");
  }
  const companies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const problem of problems ?? []) {
      for (const name of problem.companies ?? []) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    return [...counts].sort(([a], [b]) => a.localeCompare(b));
  }, [problems]);
  const visibleProblems = problems?.filter(p =>
    (!company || p.companies?.includes(company)) &&
    (!difficulty || p.difficulty === difficulty) &&
    (!topic || p.topic === topic)
  ) ?? [];
  const [round, setRound] = useState<RemoteRound | null>(null);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listProblems()
      .then((p) => alive && setProblems(p))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  // One round per chosen problem; picking another (or going back to the list) starts clean.
  useEffect(() => {
    setRound(null);
    setResult(null);
    if (!problemId) return;
    let alive = true;
    // Signed in, so a submitted round lands on the skill graph: M07 keeps the
    // student on the round and records it in M04 (good_and_bads #17, 2026-11-22).
    // Every call of the round carries it; M07 reads it once, when the round opens.
    const signedIn: typeof fetch = (input, init) =>
      fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...sessionHeaders() } });
    openRemoteRound("", problemId, "python", signedIn)
      .then((r) => alive && setRound(r))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [problemId]);

  const chosen = useMemo(() => problems?.find((p) => p.id === problemId), [problems, problemId]);

  return (
    <>
      <PageHeader
        eyebrow="Practise"
        title="Live coding"
        subtitle={chosen ? chosen.title : "Write the code, run it against tests, and see how you did."}
        actions={problemId ? <Button variant="secondary" onClick={() => setParams({})}>All problems</Button> : undefined}
      />

      {error && <ErrorNote message={`${error} The coding service may not be running.`} />}

      {!problemId && !!problems?.length && (
        <div className="mx-auto mt-6 max-w-3xl">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.5fr]">
            {[
              { label: "Company", all: "All companies", value: company, change: setCompany, options: companies.map(([name]) => name) },
              { label: "Difficulty", all: "All difficulties", value: difficulty, change: setDifficulty, options: ["Easy", "Medium", "Hard"] },
              { label: "Topic", all: "All topics", value: topic, change: setTopic, options: topics },
            ].map(({ label, all, value, change, options }) => options.length > 0 && (
              <label key={label} className="grid min-w-0 gap-1.5 text-sm font-medium text-ink">
                {label}
                <select
                  className="w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-normal text-ink focus:ring-2 focus:ring-brand"
                  value={value}
                  onChange={event => change(event.target.value)}
                >
                  <option value="">{all}</option>
                  {options.map((option, index) => (
                    <option key={option} value={option}>
                      {label === "Company" ? option + " (" + companies[index][1] + ")" : option}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span role="status" className="text-sm text-ink-soft">
              {visibleProblems.length} {visibleProblems.length === 1 ? "problem" : "problems"}
            </span>
            {filtered && <button type="button" onClick={clearFilters} className="text-sm font-medium text-ink underline underline-offset-4">Clear filters</button>}
          </div>
          {company && <p className="mt-2 text-sm text-ink-soft">Company sets group practice patterns. They don’t represent interview histories.</p>}
        </div>
      )}

      {!problemId &&
        (problems === null ? (
          !error && <SkeletonRows label="Loading problems" rows={4} className="mx-auto mt-6 max-w-xl" />
        ) : problems.length === 0 ? (
          <EmptyState title="No problems yet">The coding service has no problems to set.</EmptyState>
        ) : visibleProblems.length === 0 ? (
          <EmptyState title="No matching problems">Change a filter or clear all filters to see the full bank.</EmptyState>
        ) : (
          <ul className="mx-auto mt-4 grid max-w-3xl gap-2">
            {visibleProblems.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setParams({ problem: p.id })}
                  className="panel flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:border-line-strong"
                >
                  <span className="font-medium text-ink">{p.title}
                    {p.topic && <span className="mt-1 block text-xs font-normal text-ink-soft">{p.topic}</span>}
                  </span>
                  <span className="rounded-md bg-surface-sunken px-2 py-0.5 text-xs text-ink-soft">{p.difficulty}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}

      {problemId && !round && !error && <SkeletonRows label="Starting your round" rows={3} className="mx-auto mt-6 max-w-xl" />}

      {problemId && round && (
        <>
          <LiveCoding
            key={round.turnId}
            request={round.request}
            judge={round.judge}
            onSubmit={({ language, code }) => {
              setError(null);
              round
                .submit(language, code)
                .then(setResult)
                .catch((e: Error) => setError(e.message));
            }}
          />
          {result && <Result result={result} onAgain={() => setParams({})} />}
        </>
      )}
    </>
  );
}
