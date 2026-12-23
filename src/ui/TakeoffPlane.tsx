/**
 * The welcome's promise (2026-12-24), in place of the ticket: where the student is, "Academically qualified", is a
 * sheet of paper. Tapped, it folds into a paper plane, flies a loop, writes "Industry ready" into view as it passes
 * under the words, and comes to rest beside them. The words are where the student is heading, never a status they
 * already hold (A19). Colours are the candidate pass's own (`--cp-*`), so it follows the theme. Styles: `.wf-plane*`.
 */
import { useEffect, useRef, useState } from "react";

type Point = [number, number];

/** The sheet's six corners at each step of the fold: flat, top corners in, a dart, the plane (nose up). */
const FOLDS: Record<"N" | "TL" | "BL" | "BC" | "BR" | "TR", Point>[] = [
  { N: [0, -95], TL: [-75, -95], BL: [-75, 95], BC: [0, 95], BR: [75, 95], TR: [75, -95] },
  { N: [0, -95], TL: [-75, -22], BL: [-75, 95], BC: [0, 95], BR: [75, 95], TR: [75, -22] },
  { N: [0, -92], TL: [-60, 48], BL: [-42, 92], BC: [0, 78], BR: [42, 92], TR: [60, 48] },
  { N: [0, -58], TL: [-46, 42], BL: [-13, 30], BC: [0, 40], BR: [13, 30], TR: [46, 42] },
];

/** Four triangles that tile the sheet, and how much paper (against the card) each shows once folded. */
const FACETS = [
  { corners: ["N", "TL", "BL"], folded: 100 },
  { corners: ["N", "BL", "BC"], folded: 66 },
  { corners: ["N", "BC", "BR"], folded: 80 },
  { corners: ["N", "BR", "TR"], folded: 90 },
] as const;

/** Up from the middle, round a loop on the left, level under the words, then up to rest at the top right. */
const FLIGHT = "M240 160 C222 60 130 40 80 85 C20 140 10 232 80 232 L390 232 C450 232 468 160 432 62";
/** Where the words start and end, for the line the plane draws under them. */
const WORDS_FROM = 52;
const WORDS_TO = 428;

const FOLD_S = 1.3;
const TAKEOFF_S = 1.55;
const FLIGHT_S = 2.5;
const END_S = 4.4;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const paper = (percent: number) => `color-mix(in oklab, var(--cp-ink) ${percent}%, var(--cp-bg))`;

export function TakeoffPlane({ onLanded }: { onLanded: () => void }) {
  const [phase, setPhase] = useState<"ready" | "flying" | "landed">("ready");
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (phase !== "flying") return;
    const root = svg.current;
    if (!root) return;
    const one = <T extends Element>(name: string) => root.querySelector<T>(`[data-part="${name}"]`)!;
    const path = one<SVGPathElement>("path");
    const trail = one<SVGPathElement>("trail");
    const line = one<SVGLineElement>("line");
    const reveal = one<SVGRectElement>("reveal");
    const plane = one<SVGGElement>("plane");
    const ink = one<SVGGElement>("ink");
    const heading = one<SVGTextElement>("heading");
    const facets = root.querySelectorAll<SVGPolygonElement>("[data-facet]");
    const length = path.getTotalLength();
    const start = performance.now();
    let written = 0;
    let frame = 0;

    const draw = (now: number) => {
      const t = Math.min(END_S, (now - start) / 1000);

      const fold = clamp(t / FOLD_S) * (FOLDS.length - 1);
      const step = Math.min(FOLDS.length - 2, Math.floor(fold));
      const u = ease(clamp(fold - step));
      facets.forEach((el, i) => {
        const facet = FACETS[i]!;
        el.setAttribute("points", facet.corners.map((c) => `${mix(FOLDS[step]![c][0], FOLDS[step + 1]![c][0], u)},${mix(FOLDS[step]![c][1], FOLDS[step + 1]![c][1], u)}`).join(" "));
        const colour = paper(Math.round(mix(100, facet.folded, clamp(fold / 2))));
        el.style.fill = colour;
        el.style.stroke = colour;
      });
      ink.style.opacity = String(1 - clamp(t / 0.4));

      const flown = clamp((t - TAKEOFF_S) / FLIGHT_S);
      const d = length * ease(flown);
      const at = path.getPointAtLength(d);
      const ahead = path.getPointAtLength(Math.min(length, d + 2));
      const behind = path.getPointAtLength(Math.max(0, d - 2));
      const along = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI + 90;
      // On the pad the sheet swings round to face the way it will leave.
      const first = path.getPointAtLength(2);
      const leaving = (Math.atan2(first.y - 160, first.x - 240) * 180) / Math.PI + 90;
      const angle = flown > 0 ? along : leaving * ease(clamp((t - 1.2) / 0.35));
      plane.setAttribute("transform", `translate(${at.x} ${at.y}) rotate(${angle}) scale(${mix(1, 0.55, ease(clamp(flown * 4)))})`);

      let points = "";
      for (let x = Math.max(0, d - 170); x < d - 18; x += 6) {
        const p = path.getPointAtLength(x);
        points += `${points ? " L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      }
      trail.setAttribute("d", points);
      trail.style.opacity = String(1 - clamp((flown - 0.85) / 0.15));

      // The words appear behind the plane on its level run, and the line under them grows with them.
      if (flown > 0 && at.y > 225) written = Math.max(written, at.x + 10);
      if (flown > 0.8) written = 480;
      reveal.setAttribute("width", String(written));
      line.setAttribute("x2", String(Math.max(WORDS_FROM, Math.min(WORDS_TO, written))));
      line.style.opacity = written > WORDS_FROM ? "1" : "0";
      heading.style.opacity = String(clamp((t - 3.4) / 0.5));

      if (t < END_S) frame = requestAnimationFrame(draw);
      else {
        setPhase("landed");
        onLanded();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [phase, onLanded]);

  return (
    <div className="wf-plane-wrap">
      <button type="button" className={`wf-plane wf-plane-${phase}`} onClick={() => setPhase("flying")} disabled={phase !== "ready"} aria-label="Send it off: where you are, academically qualified">
        <svg ref={svg} viewBox="0 0 480 280" aria-hidden="true">
          <defs>
            <clipPath id="wf-plane-words">
              <rect data-part="reveal" x="0" y="0" width="0" height="280" />
            </clipPath>
          </defs>
          <path data-part="path" d={FLIGHT} fill="none" />
          <path data-part="trail" className="wf-plane-trail" />
          <line data-part="line" className="wf-plane-line" x1={WORDS_FROM} y1="232" x2={WORDS_FROM} y2="232" />
          <g clipPath="url(#wf-plane-words)">
            <text className="wf-plane-words" x="240" y="204">
              Industry ready
            </text>
          </g>
          <text data-part="heading" className="wf-plane-heading" x="240" y="134">
            Where you&apos;re heading
          </text>
          <g data-part="plane" transform="translate(240 160)">
            <g className="wf-plane-float">
              {FACETS.map((facet, i) => (
                <polygon key={i} data-facet points={facet.corners.map((c) => FOLDS[0]![c].join(",")).join(" ")} />
              ))}
              <g data-part="ink" className="wf-plane-ink">
                <text className="wf-plane-label" y="-50">
                  Where you are
                </text>
                <text className="wf-plane-now" y="-10">
                  Academically
                </text>
                <text className="wf-plane-now" y="16">
                  qualified
                </text>
                <path className="wf-plane-rules" d="M-48 40H48M-48 55H48M-48 70H14" />
                <circle className="wf-plane-seal" cx="42" cy="73" r="10" />
              </g>
            </g>
          </g>
        </svg>
      </button>
      <p className="wf-tear-hint">{phase === "ready" ? "Tap the sheet to send it off" : ""}</p>
      {phase === "landed" && <p className="sr-only">Where you&apos;re heading: industry ready. Your first interview is the next step.</p>}
    </div>
  );
}
