/**
 * `/system-design`: the System Design IRL series (M08's story track).
 *
 * One concept per episode, told through how a real company met a real problem.
 * Only what exists is shown as ready: the pilot video is S1E05, S1E01 has a
 * script and voiceover, and the Canvas itself is specified but not built.
 * Counts come from plan_in_depth/Series_System_Design_IRL.md (47 verified
 * episodes planned, 18 waiting on a source).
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

const STATUS: { name: string; note: string; tone: "warning" | "neutral"; label: string }[] = [
  { name: "S1E05 · WhatsApp", note: "Pilot video rendered, 89 seconds.", tone: "warning", label: "In progress" },
  { name: "S1E01 · Zomato", note: "Script and voiceover done.", tone: "warning", label: "In progress" },
  { name: "Canvas (M08)", note: "Specified, not built yet.", tone: "neutral", label: "Planned" },
];

export function SystemDesign() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="System design"
        subtitle="Real companies, real problems. One concept per episode, from beginner to expert."
      />

      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <ol className="space-y-2.5">
            {SEASONS.map((s) => (
              <li
                key={s.n}
                className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-4 rounded-xl border border-line bg-surface px-5 py-4"
              >
                <span className="font-serif text-3xl leading-none text-brand">{s.n}</span>
                <div>
                  <div className="text-[0.9375rem] font-semibold text-ink">{s.title}</div>
                  <div className="mt-0.5 text-sm text-ink-soft">{s.topics}</div>
                </div>
                <span className="hidden font-mono text-xs text-ink-faint sm:block">{s.episodes} episodes</span>
              </li>
            ))}
          </ol>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {STATUS.map((item) => (
              <div key={item.name} className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-4">
                <span>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      item.tone === "warning" ? "bg-warning/15 text-warning" : "bg-surface-sunken text-ink-soft"
                    }`}
                  >
                    {item.label}
                  </span>
                </span>
                <span className="text-sm font-semibold text-ink">{item.name}</span>
                <span className="text-xs text-ink-soft">{item.note}</span>
              </div>
            ))}
          </div>

          <p className="mt-6 max-w-xl text-xs leading-relaxed text-ink-soft">
            {TOTAL} episodes are planned with their sources already read, and 18 more wait on a source. Each episode
            is simplified, based on public sources only, and lists its sources and an as-of date. Only the pilot is a
            finished video so far.
          </p>
        </div>

        <figure className="lg:sticky lg:top-6 lg:self-start">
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
          <figcaption className="mt-3 max-w-[300px] text-xs leading-relaxed text-ink-soft">
            <b className="text-ink">S1E05 · “How many messages is a lot?”</b>
            <br />
            Pilot episode on back-of-envelope estimation, anchored in a public WhatsApp engineering talk (2014
            figures).
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
