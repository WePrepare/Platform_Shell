/**
 * `/system-design`: the System Design IRL series (M08's story track).
 *
 * One concept per episode, told through how a real company met a real problem.
 * Only what exists is shown as ready: the pilot video is S1E05 and the rest of
 * the series is planned. Counts come from
 * plan_in_depth/Series_System_Design_IRL.md (47 verified episodes planned, 18
 * waiting on a source).
 *
 * 2026-12-10: written for the student. It used to show the team's build notes
 * ("Script and voiceover done", "Canvas (M08) specified, not built yet") and
 * listed seven seasons as if they could be watched. Now the one episode out
 * comes first, the seasons say they are coming, and the build notes are gone.
 */
import { PageHeader } from "@ai/core";

const SEASONS: { n: number; title: string; topics: string; episodes: number }[] = [
  { n: 1, title: "How the internet serves you", topics: "Request journey, DNS, API styles, back-of-envelope estimation, the nines.", episodes: 7 },
  { n: 2, title: "Your first scale-up", topics: "Scaling out, load balancing, SQL vs NoSQL, caching, CDN.", episodes: 7 },
  { n: 3, title: "Handling real traffic", topics: "Eviction, blob storage, queues, rate limiting, real-time, replication.", episodes: 6 },
  { n: 4, title: "Scaling data", topics: "Sharding, consistent hashing, IDs, geospatial, hot keys, consistency.", episodes: 9 },
  { n: 5, title: "When things break", topics: "Failover, retries, circuit breakers, idempotency, chaos, postmortems.", episodes: 9 },
  { n: 6, title: "Distributed systems internals", topics: "Consensus, quorums, conflict resolution, LSM trees, global consistency.", episodes: 5 },
  { n: 7, title: "Interview mastery", topics: "The five-phase framework and full walkthroughs: chat, streaming, ride-hailing.", episodes: 4 },
];

const TOTAL = SEASONS.reduce((sum, s) => sum + s.episodes, 0);

export function SystemDesign() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="System design"
        subtitle="Real companies, real problems. One concept per episode, from beginner to expert."
      />

      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <figure className="lg:order-last lg:sticky lg:top-6 lg:self-start">
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-brand-line bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand">
            Out now · episode 1 of {TOTAL}
          </p>
          <video
            controls
            preload="none"
            playsInline
            poster="/media/S1E05_poster.jpg"
            aria-label="System Design IRL, episode S1E05: how many messages is a lot?"
            className="aspect-[9/16] w-full max-w-[300px] rounded-2xl border border-line bg-black shadow-lg"
          >
            <source src="/media/S1E05.mp4" type="video/mp4" />
          </video>
          <figcaption className="mt-3 max-w-[300px] text-sm leading-relaxed text-ink-soft">
            <span className="block font-semibold text-ink">“How many messages is a lot?”</span>
            Back-of-envelope estimation, from a public WhatsApp engineering talk (2014 figures). About a
            minute and a half.
          </figcaption>
        </figure>

        <div>
          <h2 className="text-sm font-semibold text-ink">The series, as it is planned</h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-soft">
            Seven seasons, {TOTAL} episodes. The first episode is out; the others appear here as they are
            finished.
          </p>
          <ol className="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {SEASONS.map((s) => (
              <li
                key={s.n}
                className="grid grid-cols-[2.25rem_1fr_auto] items-center gap-4 px-5 py-4"
              >
                <span className="text-2xl font-semibold leading-none tabular-nums text-brand">{s.n}</span>
                <div>
                  <div className="text-[0.9375rem] font-semibold text-ink">{s.title}</div>
                  <div className="mt-0.5 text-sm text-ink-soft">{s.topics}</div>
                </div>
                <span className="text-right text-xs text-ink-faint">
                  {s.episodes} episodes
                  <span className="block">{s.n === 1 ? "1 out" : "coming"}</span>
                </span>
              </li>
            ))}
          </ol>

          <p className="mt-6 max-w-xl text-sm leading-relaxed text-ink-soft">
            Each episode is simplified from public sources only, and lists those sources with the date its
            figures are from.
          </p>
        </div>
      </div>
    </div>
  );
}
