/**
 * The five milestones along the bottom of the welcome (2026-12-22).
 *
 * The founders' sketch: five hand-drawn circles, academically qualified to the first offer letter, the same
 * five the website's home page shows. A student comes across one circle at a time; the ones behind stay, and
 * each says under it what the student entered there, so they can see what they're building. The circle
 * they're on fills in as they type.
 *
 * The circles keep their places (five fixed slots) so a new one never moves the old ones. When the student moves
 * on, the line to the next circle is drawn, then the circle, the way a pen goes round, and its name appears (the
 * owner, 2026-12-22: "as you transition that should happen"). The circle left behind turns from green to grey.
 * Circles already behind the student when the page opens are simply there; going back and forward again draws
 * the circle again, because it was hidden. Styles: `.ms-*` in theme.css.
 */
import { useRef, type CSSProperties } from "react";
import { MILESTONES } from "../lib/welcomeSteps";

/** Drawn by hand, each slightly differently, ending past where it began, as a pen does. The website's
 *  `data/journey.mjs` draws the same five, in a 200 x 200 box; here the box is cropped to the rings, so the
 *  words inside are measured against the circle that is drawn. */
const RINGS = [
  "M104 18C56 14 20 52 22 100c2 50 40 84 86 82 48-2 76-40 74-86-2-44-38-78-84-76-20 1-38 8-50 20",
  "M96 21c-46 4-78 42-74 86 4 46 42 76 86 74 46-2 76-38 72-84-4-44-40-74-82-72-16 1-30 6-40 14",
  "M112 14C62 12 22 50 24 98c2 52 44 86 90 82 44-4 70-42 66-88-4-42-36-72-80-72-22 0-40 10-50 26",
  "M100 22c-48 0-80 34-78 80 2 48 38 78 84 76 48-2 74-36 72-82-2-46-36-76-80-74-24 2-42 12-50 26",
  "M98 18c-44 2-76 40-74 84 2 48 40 82 88 78 44-4 72-42 68-86-4-42-38-74-82-72-18 1-34 8-46 20",
];

export function MilestonePath({
  reached,
  lines,
  finished = false,
}: {
  /** The milestone the student is on, 0-4. Every one before it is done. */
  reached: number;
  /** What the student entered at each milestone, in their words; "" shows nothing. */
  lines: readonly string[];
  /** The welcome is done: all five are shown, the last one as reached. */
  finished?: boolean;
}) {
  const on = finished ? MILESTONES.length - 1 : reached;
  // Circles behind the student when the welcome opens are not drawn again; the one they are on is.
  const firstOn = useRef(on);
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-canvas">
      <div
        className="mx-auto w-full max-w-5xl px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        role="progressbar"
        aria-label="Your path"
        aria-valuemin={1}
        aria-valuemax={MILESTONES.length}
        aria-valuenow={on + 1}
        aria-valuetext={`Milestone ${on + 1} of ${MILESTONES.length}: ${MILESTONES[on]}`}
      >
        <ol className="grid grid-cols-5">
          {MILESTONES.map((name, i) => {
            const shown = i <= on;
            const current = i === on;
            const goal = i === MILESTONES.length - 1;
            const draws = shown && i >= firstOn.current;
            return (
              <li
                key={name}
                aria-current={current ? "step" : undefined}
                aria-hidden={shown ? undefined : true}
                className={`relative flex flex-col items-center gap-2 text-center [--ring:3.25rem] sm:[--ring:6.75rem] ${shown ? "" : "invisible"}`}
              >
                {i < on && (
                  // The hairline to the next circle, through both centres.
                  <span
                    aria-hidden="true"
                    className={`absolute top-[calc(var(--ring)/2)] left-[calc(50%+var(--ring)/2+0.5rem)] h-px w-[calc(100%-var(--ring)-1rem)] bg-line-strong ${i + 1 >= firstOn.current ? "ms-join" : ""}`}
                  />
                )}
                <div className="relative grid aspect-square w-[var(--ring)] place-items-center">
                  <svg viewBox="14 8 172 180" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
                    <path
                      d={RINGS[i]}
                      pathLength={1}
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      className={`ms-ring ${draws ? "ms-draw" : ""} ${current || (goal && finished) ? "stroke-brand" : "stroke-ink-soft"}`}
                      style={{ "--ms-wait": i > 0 ? "300ms" : "0ms" } as CSSProperties}
                      strokeWidth={current ? 2 : 1.5}
                    />
                  </svg>
                  <span
                    style={{ "--ms-wait": i > 0 ? "300ms" : "0ms" } as CSSProperties}
                    className={`relative hidden w-[72%] text-[0.6875rem] leading-tight font-medium sm:block ${draws ? "ms-name" : ""} ${
                      current ? "text-ink" : "text-ink-soft"
                    }`}
                  >
                    {name}
                  </span>
                  <span className="relative text-xs font-semibold text-ink-soft sm:hidden" data-numeric>
                    {i + 1}
                  </span>
                </div>
                {shown && lines[i] ? (
                  <p className="ms-detail line-clamp-3 max-w-[13rem] text-2xs leading-snug text-ink-soft">{lines[i]}</p>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
