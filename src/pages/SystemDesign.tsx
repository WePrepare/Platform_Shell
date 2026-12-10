/**
 * `/system-design`: the System Design IRL series (M08's story track).
 *
 * One concept per episode, told through how a real company met a real problem.
 * Only what exists is shown as out: the pilot video is S1E05. Every season
 * without an episode out says "Coming soon". Counts come from
 * plan_in_depth/Series_System_Design_IRL.md (47 verified episodes planned,
 * 18 waiting on a source).
 *
 * The Practice tab is M08's canvas: pick a problem, draw the architecture, write
 * the reasoning, get graded. It is its own app and server (System_Design_Canvas,
 * port 8787), framed here the way `/gd` frames Group Discussion.
 */
import { useState } from "react";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";

import { EmptyState, PageHeader, SkeletonRows } from "@ai/core";

/** The canvas app. Read from env, like every other address here. */
const SDC_WEB = (import.meta.env.VITE_SDC_URL as string | undefined) ?? "http://127.0.0.1:8787";

/** `out` is how many episodes of the season can be watched today. */
const SEASONS: { n: number; title: string; topics: string; episodes: number; out: number }[] = [
  { n: 1, title: "How the internet serves you", topics: "Request journey, DNS, API styles, back-of-envelope estimation, the nines.", episodes: 7, out: 1 },
  { n: 2, title: "Your first scale-up", topics: "Scaling out, load balancing, SQL vs NoSQL, caching, CDN.", episodes: 7, out: 0 },
  { n: 3, title: "Handling real traffic", topics: "Eviction, blob storage, queues, rate limiting, real-time, replication.", episodes: 6, out: 0 },
  { n: 4, title: "Scaling data", topics: "Sharding, consistent hashing, IDs, geospatial, hot keys, consistency.", episodes: 9, out: 0 },
  { n: 5, title: "When things break", topics: "Failover, retries, circuit breakers, idempotency, chaos, postmortems.", episodes: 9, out: 0 },
  { n: 6, title: "Distributed systems internals", topics: "Consensus, quorums, conflict resolution, LSM trees, global consistency.", episodes: 5, out: 0 },
  { n: 7, title: "Interview mastery", topics: "The five-phase framework and full walkthroughs: chat, streaming, ride-hailing.", episodes: 4, out: 0 },
];

const TOTAL = SEASONS.reduce((sum, s) => sum + s.episodes, 0);

function Practice() {
  // A cross-origin request without CORS still tells us whether anything answers on that port.
  const up = useQuery({
    queryKey: ["shell", "m08", "canvas"],
    queryFn: () => fetch(SDC_WEB, { mode: "no-cors", signal: AbortSignal.timeout(6000) }).then(() => true),
    retry: false,
    staleTime: 10_000,
  });
  if (up.isLoading) return <SkeletonRows label="Opening the canvas" rows={2} className="mx-auto mt-10 max-w-xl" />;
  if (up.isError) {
    return (
      <div className="mx-auto max-w-3xl py-12">
        <EmptyState icon="layers" title="The canvas isn't open right now">
          <p>It runs alongside the platform and has not started on this machine. The series is still here.</p>
        </EmptyState>
      </div>
    );
  }
  return (
    <iframe
      title="System design canvas"
      src={SDC_WEB}
      allow="clipboard-write"
      className="mt-4 block h-[calc(100dvh-13rem)] min-h-[36rem] w-full rounded-xl border border-line bg-surface"
    />
  );
}

export function SystemDesign() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "practice" ? "practice" : "series";
  // The pilot grows a little while it plays, so the eye goes to it.
  const [playing, setPlaying] = useState(false);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="System design"
        subtitle="Real companies, real problems. One concept per episode, from beginner to expert."
      />

      <div role="group" aria-label="System design" className="mt-4 inline-flex rounded-lg border border-line bg-surface-sunken p-0.5">
        {(["series", "practice"] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setParams(t === "series" ? {} : { tab: t })}
            className="h-8 rounded-md px-4 text-sm text-ink-soft aria-pressed:bg-surface aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sm"
          >
            {t === "series" ? "Series" : "Practice"}
          </button>
        ))}
      </div>

      {tab === "practice" ? (
        <Practice />
      ) : (
        <div className="mt-8 space-y-10">
          <section
            aria-label="Pilot episode"
            className="grid gap-6 overflow-hidden rounded-2xl border border-line bg-surface p-5 sm:grid-cols-[220px_minmax(0,1fr)] sm:items-center sm:p-6"
          >
            <video
              controls
              preload="none"
              playsInline
              poster="/media/S1E05_poster.jpg"
              aria-label="System Design IRL, episode S1E05: how many messages is a lot?"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
              className={`aspect-[9/16] w-full max-w-[220px] origin-center rounded-xl border border-line bg-black transition-[transform,box-shadow] duration-300 ease-out motion-reduce:transition-none ${
                playing ? "scale-[1.12] shadow-2xl" : "shadow-lg"
              }`}
            >
              <source src="/media/S1E05.mp4" type="video/mp4" />
            </video>
            <div>
              <span className="inline-flex rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-medium text-brand">Pilot episode</span>
              <h2 className="mt-3 font-serif text-2xl leading-tight text-ink">“How many messages is a lot?”</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
                Back-of-envelope estimation, told through a public WhatsApp engineering talk (2014 figures). 89 seconds,
                one idea.
              </p>
              <p className="mt-1 text-xs text-ink-faint">Season 1 · Episode 5</p>
              <button
                type="button"
                onClick={() => setParams({ tab: "practice" })}
                className="mt-5 inline-flex h-9 items-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-line-strong"
              >
                Practice on the canvas
              </button>
            </div>
          </section>

          <section aria-label="Seasons">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-sm font-semibold text-ink">The series</h2>
              <span className="font-mono text-xs text-ink-faint">{TOTAL} episodes planned</span>
            </div>
            <ol className="mt-3 grid gap-3 sm:grid-cols-2">
              {SEASONS.map((s) => (
                <li
                  key={s.n}
                  className={`flex gap-4 rounded-xl border border-line bg-surface p-4 ${s.out ? "" : "bg-surface/60"}`}
                >
                  <span className={`font-serif text-3xl leading-none ${s.out ? "text-brand" : "text-ink-faint"}`}>{s.n}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className={`text-[0.9375rem] font-semibold ${s.out ? "text-ink" : "text-ink-soft"}`}>{s.title}</div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          s.out ? "bg-brand/10 text-brand" : "bg-surface-sunken text-ink-soft"
                        }`}
                      >
                        {s.out ? `${s.out} of ${s.episodes} out` : "Coming soon"}
                      </span>
                    </div>
                    <div className="mt-1 text-sm text-ink-soft">{s.topics}</div>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <p className="max-w-xl text-xs leading-relaxed text-ink-soft">
            Each episode is simplified, based on public sources only, and lists its sources and an as-of date. Only the
            pilot is a finished video so far; the rest are coming soon.
          </p>
        </div>
      )}
    </div>
  );
}
