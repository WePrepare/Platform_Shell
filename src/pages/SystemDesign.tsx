/**
 * `/system-design`: M08, the System Design canvas, with a way into the series.
 *
 * The canvas is the module: draw an architecture, keep notes with checked
 * numbers, work through the five phases, and see the questions the design
 * raises (src/canvas). It runs in the browser; the interviewer's voice, scoring,
 * sync and photo upload are specified and not built, and the page says so.
 *
 * The series, System Design IRL, has its own page (`/system-design/series`,
 * pages/SeriesReels.tsx), a feed of short vertical episodes. Its banner is above
 * the canvas, not under it: the canvas is not offered on a phone, the series is,
 * and a student on a phone should land on something they can use.
 */
import { PageHeader } from "@ai/core";
import { Link } from "react-router-dom";

import { Canvas } from "../canvas/Canvas";
import { EPISODES } from "../lib/series";

function SeriesBanner() {
  return (
    <Link
      to="/system-design/series"
      className="panel group mt-6 flex items-center gap-5 p-4 transition-colors hover:border-brand sm:p-5"
      aria-label="Watch System Design IRL, the series"
    >
      <img
        src="/media/S1E05_poster.jpg"
        alt=""
        width={72}
        height={128}
        loading="lazy"
        className="aspect-[9/16] w-[4.5rem] shrink-0 rounded-xl border border-line bg-black object-cover"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-ink-faint">The series</span>
        <span className="mt-0.5 block text-lg font-semibold text-ink">System Design IRL</span>
        <span className="mt-1 block max-w-xl text-sm text-ink-soft">
          Short vertical episodes on how real companies met real problems, one idea each. Start with “How many messages is a lot?”, the estimation you do in the
          canvas’s Estimate phase.
        </span>
        <span className="mt-1.5 block text-xs text-ink-faint">{EPISODES.length} episodes planned · 1 finished video so far</span>
      </span>
      <span className="hidden shrink-0 items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white group-hover:opacity-90 sm:inline-flex">
        Watch the series <span aria-hidden>→</span>
      </span>
    </Link>
  );
}

export function SystemDesign() {
  return (
    <div className="mx-auto max-w-[88rem]">
      <PageHeader
        title="System design"
        subtitle="Draw an architecture while you explain it, and see the questions a real interviewer would ask about it."
      />

      <SeriesBanner />

      {/* FR-8.15: the canvas is not offered on a small screen; the series still is. */}
      <div className="mt-5 hidden lg:block">
        <Canvas />
      </div>
      <p className="panel mt-5 p-5 text-sm text-ink-soft lg:hidden">
        The canvas needs a larger screen. Open this page on a laptop to draw a design; the series above works anywhere.
      </p>
    </div>
  );
}
