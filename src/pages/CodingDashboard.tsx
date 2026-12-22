import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import type { ProblemSummary } from "@ai/m07";
import { status, suggestions, summary, type Progress } from "../lib/codingProgress";

const levels = ["Easy", "Medium", "Hard"];
const control = "w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink focus:outline-brand";
const pageSize = 20;

function Bar({ name, items, progress }: { name: string; items: ProblemSummary[]; progress: Progress }) {
  const { solved, total, percent } = summary(items, progress);
  return (
    <div className="min-w-0 text-xs">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="font-medium text-ink">{name}</span>
        <span className="shrink-0 tabular-nums text-ink-soft">{solved} / {total} · {Math.round(percent)}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line">
        <div style={{ width: percent + "%" }} className="h-full rounded-full bg-brand" />
      </div>
    </div>
  );
}

function Bookmark({ saved }: { saved: boolean }) {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z" />
  </svg>;
}

interface Props {
  problems: ProblemSummary[];
  progress: Progress;
  toggle: (id: string) => void;
  open: (id: string) => void;
}

export function CodingDashboard({ problems, progress, toggle, open }: Props) {
  const [params, setParams] = useSearchParams();
  const [group, setGroup] = useState<"topic" | "company">(params.has("company") ? "company" : "topic");
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setToday(new Date());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  // Router navigation may be deferred. Keep typing synchronous even on a busy page.
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const topic = params.get("topic");
  const company = params.get("company");
  const difficulty = params.get("difficulty");
  const state = params.get("status");
  const saved = params.has("saved");
  const filtered = query || company || topic || difficulty || state || saved;
  const change = (key: string, value: string) => {
    if (key === "company" || key === "topic") setGroup(key);
    const next = new URLSearchParams(params);
    next.delete("page");
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const groups = { company: new Map<string, ProblemSummary[]>(), topic: new Map<string, ProblemSummary[]>() };
  function add(map: Map<string, ProblemSummary[]>, key: string, p: ProblemSummary) {
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(p);
  }
  for (const p of problems) {
    if (p.topic) add(groups.topic, p.topic, p);
    for (const c of p.companies ?? []) add(groups.company, c, p);
  }
  const topics = [...groups.topic.keys()].sort();
  const companies = [...groups.company.keys()].sort();
  const { solved, total, percent } = summary(problems, progress);
  const attempted = problems.filter(p => status(progress[p.id]) === "Attempted").length;
  const bookmarks = problems.filter(p => progress[p.id]?.saved).length;
  const { recent, daily } = suggestions(problems, progress, today);
  const pick = daily ?? recent;
  const visible = problems.filter(p =>
    (!topic || p.topic === topic) && (!company || p.companies?.includes(company)) &&
    (!state || status(progress[p.id]) === state) && (!difficulty || p.difficulty === difficulty) &&
    (!saved || progress[p.id]?.saved) &&
    [p.title, p.topic, p.id, ...(p.companies ?? [])].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const page = Math.min(pages, Math.max(1, parseInt(params.get("page") ?? "1", 10) || 1));
  const start = (page - 1) * pageSize;
  const filters = [
    { key: "company", label: "Company", all: "All companies", options: companies },
    { key: "difficulty", label: "Difficulty", all: "All difficulties", options: levels },
    { key: "topic", label: "Topic", all: "All topics", options: topics },
    { key: "status", label: "Status", all: "All statuses", options: ["Not started", "Attempted", "Solved"] },
  ];
  const names = group === "company" ? companies : topics;
  return (
    <div className="mt-5 grid min-w-0 gap-5">
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <section aria-label="Overall progress" className="panel flex flex-wrap items-center gap-6 p-5 sm:p-6">
          <div className="relative mx-auto grid size-36 shrink-0 place-content-center text-center">
            <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="53" fill="none" strokeWidth="9" className="stroke-line" />
              {solved > 0 && <circle cx="60" cy="60" r="53" pathLength="100" strokeDasharray={percent + " 100"}
                strokeLinecap="round" fill="none" strokeWidth="9" className="stroke-brand" />}
            </svg>
            <div className="tabular-nums text-ink"><strong className="text-3xl">{solved}</strong><span className="text-sm text-ink-soft"> / {total}</span></div>
            <span className="text-xs text-ink-soft">Solved · {Math.round(percent)}%</span>
          </div>
          <div className="grid min-w-36 flex-1 gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <h2 className="font-semibold text-ink">Your progress</h2>
              <span className="text-xs text-ink-soft">{attempted} attempted</span>
            </div>
            {levels.map(level => <Bar key={level} name={level} items={problems.filter(p => p.difficulty === level)} progress={progress} />)}
          </div>
        </section>

        <section className="relative isolate flex flex-col justify-center overflow-hidden rounded-panel bg-[#142f28] p-6 text-white">
          <svg className="pointer-events-none absolute right-0 top-0 -z-10 h-full w-1/2" viewBox="0 0 180 220" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => <ellipse key={i} cx="208" cy="100" rx={50+i*6} ry={75+i*7} transform="rotate(34 208 100)" fill="none" stroke="#90daa7" strokeOpacity=".16" />)}
          </svg>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#b5ecc5]">{daily ? "Daily pick" : recent ? "Continue practice" : "Bank complete"}</p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">{pick?.title ?? "All problems solved"}</h2>
          {pick ? <>
            <p className="mt-1 text-sm text-[#d3e5db]">{pick.difficulty} · {pick.topic}</p>
            <button className="mt-5 self-start rounded-lg bg-[#c9f4c8] px-4 py-2 text-sm font-semibold text-[#142f28] hover:bg-white" onClick={() => open(pick.id)}>
              {daily ? "Start problem" : "Continue"} <span aria-hidden="true">→</span>
            </button>
          </> : <p className="mt-2 text-sm">Revisit a saved problem to keep practising.</p>}
        </section>
      </div>
      {recent && daily && (
        <button className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-brand-line bg-brand-soft px-4 py-3 text-left text-sm text-ink hover:underline" onClick={() => open(recent.id)}>
          <span className="text-ink-soft">Continue where you left off</span>
          <strong>{recent.title}</strong><span className="ml-auto">Resume →</span>
        </button>
      )}

      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_15rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
      <section className="panel min-w-0 p-5 lg:col-start-2 lg:row-start-1" aria-label="Progress by group">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-ink">Progress by {group}</h2>
          <div className="flex rounded-lg bg-surface-sunken p-1 text-xs">
            {(["topic", "company"] as const).map(key => (
              <button key={key} aria-pressed={group === key} onClick={() => setGroup(key)}
                className={"rounded-md px-3 py-1.5 font-medium " + (group === key ? "bg-brand text-on-brand" : "text-ink-soft")}>
                {key === "topic" ? "Topics" : "Companies"}
              </button>
            ))}
          </div>
        </div>
        {group === "company" && <p className="mb-3 text-xs text-ink-soft">Practice sets reflect company focus patterns, not interview histories.</p>}
        <div className="grid max-h-40 gap-x-6 gap-y-2 overflow-y-auto pr-2 sm:grid-cols-2 lg:max-h-[42rem] lg:grid-cols-1">
          {names.map(name => <button key={name} aria-pressed={params.get(group) === name}
            onClick={() => change(group, params.get(group) === name ? "" : name)}
            className="min-w-0 rounded-lg p-2 text-left hover:bg-surface-sunken aria-pressed:bg-brand-soft">
            <Bar name={name} items={groups[group].get(name)!} progress={progress} />
          </button>)}
        </div>
      </section>

      <section aria-label="Problem bank" className="min-w-0 scroll-mt-20 lg:col-start-1 lg:row-start-1" id="coding-bank">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold text-ink">Problem bank</h2>
          <span role="status" className="text-sm text-ink-soft">{visible.length} {visible.length === 1 ? "problem" : "problems"}</span>
          <button aria-pressed={saved} onClick={() => change("saved", saved ? "" : "1")} className="ml-auto flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink hover:border-brand aria-pressed:bg-brand-soft">
            <Bookmark saved={saved} /> Revision ({bookmarks})
          </button>
        </div>
        <div className="my-3 grid grid-cols-2 gap-2 xl:grid-cols-4">
          <input type="search" className={control+" col-span-full"} value={query} aria-label="Search problems" placeholder="Search by problem, topic or company" onChange={e => { setQuery(e.target.value); change("q", e.target.value); }} />
          {filters.map(({ key, label, all, options }) => (
            <select key={key} aria-label={label} className={control} value={params.get(key) ?? ""} onChange={e => change(key, e.target.value)}>
              <option value="">{all}</option>
              {options.map(option => <option key={option} value={option}>{key === "company" ? option+" ("+groups.company.get(option)?.length+")" : option}</option>)}
            </select>
          ))}
        </div>
        {filtered && <button onClick={() => { setQuery(""); setParams({}, { replace: true, preventScrollReset: true }); }} className="mb-3 text-sm font-medium text-ink underline underline-offset-4">Clear filters</button>}
        {company && <p className="mb-3 text-xs text-ink-soft">These exercises practise {company}’s focus patterns. They don’t document interview questions.</p>}
        {visible.length === 0 ? <p className="panel p-6 text-sm text-ink-soft">{saved && !bookmarks ? "Save a problem with its bookmark to review it here." : "No matching problems. Try a different filter."}</p> :
          <ul className="panel divide-y divide-line overflow-hidden">
            {visible.slice(start, start+pageSize).map(p => {
              const entry = progress[p.id];
              const label = status(entry);
              return <li key={p.id} className="flex items-center gap-2 px-3 hover:bg-surface-sunken sm:px-5">
                <button onClick={() => open(p.id)} className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 py-3 text-left sm:grid-cols-[1fr_6rem_7rem]">
                  <span className="text-sm font-medium text-ink">{p.title}<span className="block text-xs font-normal text-ink-soft">{p.topic}</span></span>
                  <span className="text-xs font-medium text-ink-soft">{p.difficulty}</span>
                  <span className={"text-xs "+(entry?.solved ? "font-semibold text-brand" : "text-ink-soft")}>{entry?.solved && "✓ "}{label}</span>
                </button>
                <button onClick={() => toggle(p.id)} aria-pressed={!!entry?.saved} aria-label={"Save for revision: "+p.title} title={entry?.saved ? "Remove from revision" : "Save for revision"}
                  className="rounded-lg p-3 text-ink-soft hover:bg-brand-soft aria-pressed:text-brand"><Bookmark saved={!!entry?.saved} /></button>
              </li>;
            })}
          </ul>}
        {pages > 1 && <nav aria-label="Problem pages" className="mt-3 flex items-center justify-between text-sm text-ink">
          {[-1,1].map(dir => <button key={dir} disabled={dir < 0 ? page === 1 : page === pages} className="rounded-lg border border-line px-3 py-2 disabled:opacity-40 last:order-last"
            onClick={() => { change("page", String(page+dir)); document.getElementById("coding-bank")?.scrollIntoView({ block: "start" }); }}>{dir < 0 ? "Previous" : "Next"}</button>)}
          <span>Page {page} of {pages}</span>
        </nav>}
      </section>
      </div>
    </div>
  );
}
