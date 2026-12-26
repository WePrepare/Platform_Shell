/**
 * History — every interview, and how the student has changed across them.
 *
 * Today shows the last four sessions; there was no page with all of them and
 * no way to see change over time. This one reads M06's session list (up to the
 * backend's 200) and M04's trajectory, and says what moved in words: a topic
 * "moved up" when its latest estimate is above its first. Counts and
 * directions, never a readiness score.
 */
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { Icon, PageHeader, ServiceDown, SkeletonRows, candidateIdOf, instant, plural, relativeDays, useSession } from "@ai/core";
import { useMastery, useTrajectory } from "@ai/m04";
import { needsWork, times, topicName, useHistory, useReport, type SessionSummary } from "@ai/m06";

import { useOtherPractice } from "../lib/otherPractice";
import { practised } from "../lib/practice";
import { interviewTally, type TallyRow } from "../lib/practiceTally";
import { checkpointIds } from "../roadmap";

const MODE_LABEL: Record<string, string> = {
  practice: "Practice",
  mock: "Mock",
  real_drive: "Real drive",
  final_boss: "Final boss",
};

function monthOf(iso: string): string {
  return instant(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** A name reduced to its words, so "NLP Fundamentals" and "nlp_fundamentals" meet. */
const wordsOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** "Hash Function Design" as "hash function design", keeping "NLP" or "SQL" as written. */
const quiet = (s: string) =>
  s.replace(/[A-Za-z0-9]+/g, (w) => (/[A-Z].*[A-Z]/.test(w) ? w : w.toLowerCase()));

/** How many of the most recent rows read their notes for a one-line outcome. */
const WITH_OUTCOME = 12;

/** "Process vs thread, hashing · 1 held, 2 to work on" — from the interview's
 *  notes (2026-12-10). Seven rows reading "Mock interview · date · minutes"
 *  said nothing about which one to open. */
function Outcome({ id, names }: { id: string; names: ReadonlyMap<string, string> }) {
  const report = useReport(id);
  const qs = report.data?.questions ?? [];
  if (!report.data) return null;
  if (qs.length === 0) return <span className="block text-xs text-ink-faint">Nothing was asked in this one</span>;
  // The skill graph's own name for a concept, found by its id or by its words, before one made from the id
  // ("Nlp fundamentals"); then in sentence case like the rest of the line (round 4, 2026-12-10).
  const named = (q: (typeof qs)[number]) => {
    const raw = topicName(q);
    if (!raw) return null;
    return quiet((q.concept_id && names.get(q.concept_id)) || names.get(wordsOf(raw)) || raw);
  };
  const topics = [...new Set(qs.map(named).filter((t): t is string => !!t))];
  const held = qs.filter((q) => q.status === "correct").length;
  const work = qs.filter((q) => needsWork(q)).length;
  const parts = [
    held ? `${held} held` : "",
    work ? `${work} to work on` : "",
  ].filter(Boolean);
  return (
    // first letter only: `capitalize` made "Process Vs Thread"
    <span className="block truncate text-xs text-ink-soft first-letter:uppercase">
      <span>{topics.slice(0, 3).join(", ") || `${qs.length} question${qs.length === 1 ? "" : "s"}`}</span>
      {topics.length > 3 && ` +${topics.length - 3}`}
      {parts.length > 0 && <span className="text-ink-faint"> · {parts.join(", ")}</span>}
    </span>
  );
}

function Row({ s, detail, names }: { s: SessionSummary; detail: boolean; names: ReadonlyMap<string, string> }) {
  const finished = s.status === "ended" || s.status === "aborted";
  const minutes =
    s.started_at && s.ended_at
      ? Math.max(1, Math.round((instant(s.ended_at).getTime() - instant(s.started_at).getTime()) / 60_000))
      : null;
  return (
    <li>
      <Link
        to={finished ? `/mock/${s.id}/report` : `/mock/${s.id}`}
        className="flex items-center gap-3 rounded-lg px-3 py-3 hover:bg-surface-sunken"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-sunken text-ink-soft">
          <Icon name={s.kind === "drill" ? "zap" : "mic"} size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">
            {s.kind === "drill" ? "Defend drill" : (s.round_title ?? `${MODE_LABEL[s.mode] ?? s.mode} interview`)}
          </span>
          <span className="block text-xs text-ink-faint">
            {instant(s.created_at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
            {minutes === null
              ? ` · ${s.requested_minutes} min planned`
              : minutes > s.requested_minutes
                ? // "37 of 30 min" read as a broken counter; it ran over.
                  ` · ${minutes} min, planned ${s.requested_minutes}`
                : ` · ${minutes} min of ${s.requested_minutes}`}
          </span>
          {detail && finished && s.kind !== "drill" && <Outcome id={s.id} names={names} />}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ${
            finished ? "bg-surface-sunken text-ink-soft" : "border border-brand-line bg-brand-soft text-brand"
          }`}
        >
          {finished ? "Notes" : s.status === "planned" ? "Planned" : "Continue"}
        </span>
      </Link>
    </li>
  );
}

/** Every kind of practice and how many times it was done (26 Dec). A count that did not come is left out, never 0. */
function Practised({ rows }: { rows: TallyRow[] }) {
  const done = rows.filter((row) => row.count);
  return (
    <section className="panel p-5">
      <h2 className="text-sm font-semibold text-ink">What you've practised</h2>
      {done.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">Each kind of practice is counted here once you've done it.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {done.map((row) => (
            <li key={row.key} className="flex items-baseline justify-between gap-4 py-2 text-sm">
              <Link to={row.to} className="min-w-0 truncate text-ink hover:text-brand">
                {row.label}
              </Link>
              <span className="shrink-0 text-ink-soft" data-numeric>
                {times(row.count!)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function History() {
  const session = useSession();
  const candidate = candidateIdOf(session);
  const others = useOtherPractice(candidate);
  const history = useHistory(200);
  // A roadmap checkpoint is learning, not a mock interview: Mock's history is the interviews.
  const hidden = checkpointIds();
  // A plan that was discarded before it started is not an interview: it sat in the list as "Nothing
  // was asked in this one" under a count that left it out (21 Dec live run, #105, #110).
  const sessions = (history.data ?? []).filter(
    (s) => !hidden.has(s.id) && (s.started_at || s.status === "planned"),
  );
  const trajectory = useTrajectory(candidate);
  const mastery = useMastery(candidate, false);
  // Every concept the skill graph names: measured ones by id and by words, the rest by words.
  const names = useMemo(() => {
    const out = new Map<string, string>();
    for (const row of mastery.data?.measured ?? []) out.set(row.concept_id, row.name).set(wordsOf(row.name), row.name);
    for (const name of mastery.data?.not_yet_tested.names ?? []) out.set(wordsOf(name), name);
    return out;
  }, [mastery.data]);

  const groups = useMemo(() => {
    const out = new Map<string, SessionSummary[]>();
    for (const s of sessions) out.set(monthOf(s.created_at), [...(out.get(monthOf(s.created_at)) ?? []), s]);
    return [...out.entries()];
  }, [history.data]);

  const movers = useMemo(() => {
    const rows = (trajectory.data?.series ?? [])
      .map((series) => {
        const pts = series.points.filter((p) => p.theta !== null);
        if (pts.length < 2) return null;
        const delta = pts[pts.length - 1]!.theta! - pts[0]!.theta!;
        return { name: series.name, id: series.concept_id, delta, answers: pts.length, since: pts[0]!.observed_at };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);
    return {
      up: rows.filter((r) => r.delta > 0.15).sort((a, b) => b.delta - a.delta),
      down: rows.filter((r) => r.delta < -0.15).sort((a, b) => a.delta - b.delta),
      held: rows.filter((r) => Math.abs(r.delta) <= 0.15).length,
    };
  }, [trajectory.data]);

  const started = sessions.filter(practised).length;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="History"
        subtitle="Every mock interview you've taken, and which topics have moved since you started. Group discussions, vivas, coding and aptitude keep their own history on their pages."
      >
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <div>
            <dt className="text-2xl font-semibold tracking-tight text-ink" data-numeric>
              {history.data ? started : "—"}
            </dt>
            {/* A07: "1 interview", never "1 interviews". */}
            <dd className="text-xs text-ink-faint">{plural(history.data ? started : 0, "interview")} with answers</dd>
          </div>
          <div>
            <dt className="text-2xl font-semibold tracking-tight text-ink" data-numeric>
              {trajectory.data ? movers.up.length : "—"}
            </dt>
            <dd className="text-xs text-ink-faint">{plural(trajectory.data ? movers.up.length : 0, "topic")} moved up</dd>
          </div>
        </dl>
      </PageHeader>

      {/* minmax(0,1fr) on phones too: an auto column grew to fit a truncated (no-wrap) line,
          and the page went 570 px wide on a 390 px phone (found by the 2026-12-10 audit). */}
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Your interviews">
          {history.isLoading ? (
            <SkeletonRows label="Loading your interviews" rows={6} />
          ) : history.isError ? (
            // A91 (24 Dec audit): a failed read never looks like an empty record ("No interviews yet").
            <ServiceDown
              feature="Your interviews"
              title="Your interviews didn't load just now"
              stillWorks="Nothing is lost: they're kept, and only this list failed. You can still start a new interview."
              action={<Link to="/mock" className="font-medium text-ink underline-offset-4 hover:underline">New interview</Link>}
              onRetry={() => history.refetch().then((r) => !r.isError)}
            />
          ) : groups.length === 0 ? (
            <div className="panel p-8 text-center">
              <p className="text-sm text-ink-soft">No interviews yet.</p>
              <Link to="/mock" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand">
                <Icon name="mic" size={15} /> Take your first
              </Link>
            </div>
          ) : (
            groups.map(([month, rows]) => (
              <div key={month} className="mb-6">
                <h2 className="px-3 text-xs font-medium text-ink-faint">{month}</h2>
                <ul className="mt-1">
                  {rows.map((s) => (
                    <Row key={s.id} s={s} detail={sessions.indexOf(s) < WITH_OUTCOME} names={names} />
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>

        <aside className="space-y-4">
          {history.data && (
            <Practised
              rows={[
                ...interviewTally(sessions),
                ...others.map(({ key, label, done, to }) => ({ key, label, count: done, to })),
              ]}
            />
          )}
          <section className="panel p-5">
            <h2 className="text-sm font-semibold text-ink">How you've changed</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-faint">
              Topics you have answered more than once. Up means your latest answer was stronger than your first.
            </p>
            {trajectory.isLoading ? (
              <SkeletonRows label="Loading your progress" rows={3} className="mt-4" />
            ) : trajectory.isError ? (
              <ServiceDown
                compact
                className="mt-3"
                feature="Your progress"
                title="Your progress didn't load just now"
                onRetry={() => trajectory.refetch().then((r) => !r.isError)}
              />
            ) : movers.up.length + movers.down.length + movers.held === 0 ? (
              <p className="mt-4 text-sm text-ink-soft">
                Answer a topic twice and its change shows here.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {movers.up.slice(0, 6).map((m) => (
                  <li key={m.id} className="flex items-center gap-2 text-sm">
                    <span className="text-confirmed" aria-hidden>▲</span>
                    <span className="sr-only">Moved up:</span>
                    <Link to={`/skills?concept=${encodeURIComponent(m.id)}`} className="flex-1 truncate text-ink hover:text-brand">
                      {m.name}
                    </Link>
                    <span className="text-xs text-ink-faint" title={`First answered ${relativeDays(m.since)}`}>
                      {m.answers} answers
                    </span>
                  </li>
                ))}
                {movers.down.slice(0, 3).map((m) => (
                  <li key={m.id} className="flex items-center gap-2 text-sm">
                    <span className="text-contested" aria-hidden>▼</span>
                    <span className="sr-only">Moved down:</span>
                    <Link to={`/skills?concept=${encodeURIComponent(m.id)}`} className="flex-1 truncate text-ink hover:text-brand">
                      {m.name}
                    </Link>
                    {/* The same column as the rises: "since 2 months ago" read
                        as a different measure, and was ungrammatical. */}
                    <span className="text-xs text-ink-faint" title={`First answered ${relativeDays(m.since)}`}>
                      {m.answers} answers
                    </span>
                  </li>
                ))}
                {movers.held > 0 && (
                  <li className="text-xs text-ink-faint">
                    {movers.held} more held steady.
                  </li>
                )}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
