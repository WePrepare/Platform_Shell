/**
 * `/system-design/series`: System Design IRL as a feed of short vertical
 * episodes, one to a screen, the way people already watch short video.
 *
 * Only what exists is a video: S1E05 plays, S1E01 has a script and a voiceover,
 * and every other episode is shown as what it is, planned, with its hook, its
 * concept and the public source it is built on (src/lib/series.ts). The same
 * feed works on a phone, where the canvas does not.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { EPISODES, SEASONS, STATUS_LABEL, feed, type Episode } from "../lib/series";

const reduced = (): boolean => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The finished video: plays while it is the one on screen, stops when it is not. */
function Player({ episode, active }: { episode: Episode; active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(true);
  const still = useMemo(reduced, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (active && !still) {
      void el.play().catch(() => setPaused(true));
    } else {
      el.pause();
    }
  }, [active, still]);

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[1.75rem] bg-black shadow-lg ring-1 ring-line">
      <video
        ref={video}
        src={episode.video!.src}
        poster={episode.video!.poster}
        muted={muted}
        loop
        playsInline
        preload="metadata"
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        aria-label={`${episode.id}: ${episode.hook}`}
        className="h-full w-full object-contain"
        onClick={toggle}
      />
      {paused && (
        <button
          type="button"
          onClick={toggle}
          aria-label="Play"
          className="absolute inset-0 m-auto grid h-16 w-16 place-items-center rounded-full bg-black/55 text-2xl text-white backdrop-blur"
        >
          ▶
        </button>
      )}
      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        className="absolute right-3 bottom-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur"
      >
        {muted ? "Sound off" : "Sound on"}
      </button>
    </div>
  );
}

/** An episode that is not a video yet: its hook, large, and what it is built on. */
function Card({ episode }: { episode: Episode }) {
  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[1.75rem] p-7 text-white shadow-lg ring-1 ring-line"
      style={{ background: "radial-gradient(120% 70% at 20% 0%, #1f6f5a 0%, #0d2a22 55%, #06130f 100%)" }}
    >
      <div className="flex items-center justify-between text-xs font-medium tracking-wide text-white/70">
        <span className="font-mono">{episode.id}</span>
        <span>{episode.capstone ? "Capstone" : `Season ${episode.season}`}</span>
      </div>
      <p className="font-serif text-[1.85rem] leading-[1.15] text-balance">“{episode.hook}”</p>
      <div>
        <p className="text-sm text-white/85">{episode.concept}</p>
        <p className="mt-3 text-xs text-white/60">Built on: {episode.source}</p>
        <p className="mt-4 inline-flex rounded-full bg-white/12 px-3 py-1 text-xs font-medium text-white/90">{STATUS_LABEL[episode.status]}</p>
      </div>
    </div>
  );
}

export function SeriesReels() {
  const episodes = useMemo(feed, []);
  const [active, setActive] = useState(0);
  const slides = useRef<(HTMLElement | null)[]>([]);
  const scroller = useRef<HTMLDivElement>(null);

  // Whichever slide fills the screen is the one that plays.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { root, threshold: 0.6 },
    );
    slides.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [episodes]);

  const go = useCallback(
    (to: number) => {
      const i = Math.min(episodes.length - 1, Math.max(0, to));
      // The feed's own scroll, not scrollIntoView: that would move the page behind it as well.
      // Every slide is exactly the feed's height, so slide i starts at i screens.
      const feedEl = scroller.current;
      if (feedEl) feedEl.scrollTo({ top: i * feedEl.clientHeight, behavior: reduced() ? "auto" : "smooth" });
    },
    [episodes.length],
  );

  const season = (n: number) => go(episodes.findIndex((e) => e.season === n));
  const here = episodes[active];

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/system-design" className="text-xs font-medium text-brand hover:underline">
            ← System design canvas
          </Link>
          <h1 className="mt-1 text-2xl font-semibold text-ink">System Design IRL</h1>
          <p className="text-sm text-ink-soft">
            Real companies, real problems, one idea per episode. {EPISODES.length} planned from public sources; one is a finished video so far.
          </p>
        </div>
        <nav aria-label="Seasons" className="flex flex-wrap gap-1.5">
          {SEASONS.map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => season(s.n)}
              title={s.title}
              aria-current={here?.season === s.n ? "true" : undefined}
              className={`h-8 min-w-8 rounded-lg border px-2.5 text-xs font-medium ${
                here?.season === s.n ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface text-ink-soft hover:border-line-strong"
              }`}
            >
              S{s.n}
            </button>
          ))}
        </nav>
      </div>

      <div className="relative mt-4">
        <div
          ref={scroller}
          tabIndex={0}
          aria-label="Episodes. Scroll, or use the arrow keys."
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "PageDown") {
              e.preventDefault();
              go(active + 1);
            } else if (e.key === "ArrowUp" || e.key === "PageUp") {
              e.preventDefault();
              go(active - 1);
            }
          }}
          className="h-[calc(100dvh-13rem)] min-h-[34rem] snap-y snap-mandatory overflow-y-auto rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-brand/40 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {episodes.map((e, i) => (
            <section
              key={e.id}
              ref={(el) => {
                slides.current[i] = el;
              }}
              data-index={i}
              aria-label={`${e.id}: ${e.hook}`}
              className="flex h-full snap-start flex-col items-center justify-center gap-6 py-2 lg:flex-row lg:gap-12"
            >
              <div className="aspect-[9/16] h-[min(100%,40rem)] max-w-full">
                {e.status === "video" ? <Player episode={e} active={active === i} /> : <Card episode={e} />}
              </div>

              <div className="hidden w-72 shrink-0 lg:block">
                <p className="font-mono text-xs text-ink-faint">
                  {e.id} · {SEASONS[e.season - 1]?.title}
                </p>
                <h2 className="mt-2 text-xl leading-snug font-semibold text-ink">{e.hook}</h2>
                <p className="mt-2 text-sm text-ink-soft">{e.concept}</p>
                <p className="mt-4 text-xs text-ink-faint">Built on: {e.source}</p>
                <p
                  className={`mt-4 inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                    e.status === "video" ? "bg-confirmed-soft text-confirmed" : "bg-surface-sunken text-ink-soft"
                  }`}
                >
                  {STATUS_LABEL[e.status]}
                </p>
                <p className="mt-5">
                  <Link to="/system-design" className="text-sm font-medium text-brand hover:underline">
                    Practise it on the canvas →
                  </Link>
                </p>
              </div>
            </section>
          ))}
        </div>

        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 flex-col items-center gap-2 lg:right-4">
          <button type="button" onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous episode" className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-ink shadow-sm disabled:opacity-40">
            ↑
          </button>
          <span className="font-mono text-[0.6875rem] text-ink-faint" data-numeric>
            {active + 1}/{episodes.length}
          </span>
          <button type="button" onClick={() => go(active + 1)} disabled={active === episodes.length - 1} aria-label="Next episode" className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-ink shadow-sm disabled:opacity-40">
            ↓
          </button>
        </div>
      </div>

      {/* On a phone the side rail is hidden, so the episode's plain facts sit under the feed. */}
      {here && (
        <p className="mt-3 text-xs text-ink-faint lg:hidden">
          {here.id} · {here.concept}. Built on: {here.source}.
        </p>
      )}
    </div>
  );
}
