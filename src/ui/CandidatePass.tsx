/**
 * The candidate pass (2026-12-23): the welcome's progress is a card that builds itself. It drops in on a lanyard,
 * each answer is written onto it, and a hole is punched for every milestone left behind. The finish page is the
 * same card at full size (`ui/WelcomeFinish.tsx`), where the stamp lands.
 *
 * Beside the questions on a wide screen; a short strip above them on a narrow one. Styles: `.cp-*` in theme.css.
 */
import type { PointerEvent } from "react";

import { passRows } from "../lib/candidatePass";
import { MILESTONES } from "../lib/welcomeSteps";

/** One hole per milestone, punched once it is behind the student. */
export function PunchHoles({ punched }: { punched: number }) {
  return (
    <div
      className="cp-holes"
      role="progressbar"
      aria-label="Your path"
      aria-valuemin={0}
      aria-valuemax={MILESTONES.length}
      aria-valuenow={punched}
      aria-valuetext={`${punched} of ${MILESTONES.length} milestones done`}
    >
      {MILESTONES.map((name, i) => (
        <span key={name} aria-hidden="true" className={`cp-hole ${i < punched ? "cp-punched" : ""}`} />
      ))}
    </div>
  );
}

/** The card leans a little toward the pointer. */
const lean = (e: PointerEvent<HTMLDivElement>) => {
  if (e.pointerType !== "mouse") return;
  const box = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - box.left) / box.width - 0.5;
  const y = (e.clientY - box.top) / box.height - 0.5;
  e.currentTarget.style.transform = `perspective(900px) rotateY(${(x * 10).toFixed(1)}deg) rotateX(${(y * -10).toFixed(1)}deg)`;
};
const settle = (e: PointerEvent<HTMLDivElement>) => {
  e.currentTarget.style.transform = "";
};

export function CandidatePass({
  name,
  reached,
  lines,
}: {
  /** As typed or read off the resume; "" until then. */
  name: string;
  /** The milestone the student is on, 0-3. */
  reached: number;
  /** What the student entered at each milestone, in their words; "" shows a blank row. */
  lines: readonly string[];
}) {
  const rows = passRows(reached, lines);
  const current = rows[reached];
  return (
    <aside className="cp-wrap" aria-label="Your candidate pass">
      <div className="cp-hang">
        <span className="cp-strap" aria-hidden="true" />
        <div className="cp-card" onPointerMove={lean} onPointerLeave={settle}>
          <span className="cp-slot" aria-hidden="true" />
          <p className="cp-kicker">WePrepare candidate pass</p>
          <p className="cp-name">{name.trim() || "Your name"}</p>
          <dl className="cp-rows">
            {rows.map((r) => (
              <div key={r.label} className={`cp-row cp-${r.state}`}>
                <dt>{r.label}</dt>
                {/* Keyed on having a value, so it is written in when it first arrives and not on every keystroke. */}
                <dd key={r.value ? "written" : "blank"} className={r.value ? "cp-write" : "cp-blank"}>
                  {r.value}
                </dd>
              </div>
            ))}
          </dl>
          {/* The narrow screen's one line in place of the rows. */}
          <p className="cp-now">
            <span>{current?.label}</span>
            {current?.value}
          </p>
          <PunchHoles punched={reached} />
        </div>
      </div>
    </aside>
  );
}
