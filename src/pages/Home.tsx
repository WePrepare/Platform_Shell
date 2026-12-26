/**
 * Today — the first screen after sign-in.
 *
 * Built (2026-10-03) on what makes the products people return to worth
 * returning to, and nothing they do that this platform refuses to:
 *
 *   · ONE next thing to do, top-left, chosen from the student's own data (the
 *     2026 "AI-native dashboard" pattern: summarise and prioritise, don't make
 *     people read a grid).
 *   · The habit loop, counted honestly (lib/practice.ts): a streak of days the
 *     student actually practised, the last two weeks as a strip, and a weekly
 *     goal THEY set. Duolingo's lesson, without Duolingo's guilt: the copy says
 *     a missed day resets the streak, never the progress.
 *   · Growth you can see: how much of the skill graph you have shown, over
 *     time, from M04's trajectory — a count, not an invented readiness score.
 *
 * Every figure is a count of something that happened.
 *
 * ── The order of things (2026-10-04, round 2) ──────────────────────────────
 * The first page decides whether a student stays, so what comes first is the
 * one thing that matters most to THIS student now, and the rest follows in
 * one order: urgency, habit, feedback, progress, social.
 *
 *   · The focus card's priority: an interview left half-done, then a drive
 *     two weeks out or closer, then the first interview, then the resume,
 *     then the weak topic, then momentum. Until now "add your resume" came
 *     first, so a student eight days from TCS NQT was told to upload a file.
 *   · A student who has never practised does not get five empty cards. They
 *     get the next step, the setup steps, what the first interview unlocks,
 *     and how many others practised this week. The other cards appear once
 *     they have something to say (progressive disclosure).
 *   · A returning student reads: Focus · Streak, then Last interview (with its
 *     bands — the result is what brings people back) · Next drive, then Skill
 *     graph · Milestones, then the week's cohort as a footer. On a phone that
 *     is the same order, top to bottom.
 *   · Staff land on their own queues with counts, not on a tour of student
 *     modules.
 *   · 2026-11-13: a student with a career goal (M22) sees it after feedback
 *     and the deadline, before the skill graph: readiness and the next step.
 *     No goal, no card.
 *   · 2026-11-18: the question bank (M06) — every question met, with the
 *     answer to say, as `q_bank_discovered.pdf` — under the deadline, beside
 *     the last interview: feedback, then what to revise. No question, no card.
 */
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import {
  api,
  Icon,
  STATE_LABEL,
  ServiceDown,
  count,
  formatMinutes,
  SkeletonCards,
  candidateIdOf,
  isStaff,
  relativeDays,
  useSession,
  type IconName,
  type MasteryState,
} from "@ai/core";
import { m09Paths, useEdition } from "@ai/m09";
import { useCandidateResumes } from "@ai/m01";
import { useSavedJobs } from "@ai/m02";
import {
  useBottlenecks,
  useCurriculum,
  useMastery,
  usePracticeConsent,
  useProfile,
  useSaveProfile,
  useTrajectory,
  type StudentProfile,
} from "@ai/m04";
import {
  STATUS_ORDER,
  StatusBadge,
  topicName,
  useCohortStats,
  useHistory,
  useReport,
  QuestionBankCard,
  weakest as weakestAnswer,
  type SessionSummary,
} from "@ai/m06";
import { useDisputeQueue, useOutbox } from "@ai/m13";
import { useClaimReports, useReviewQueue } from "@ai/m15";
import { CounselNudge } from "@ai/m16";
import { TourOffer } from "@ai/m21";
import { GoalsTodayCard } from "@ai/m22";
import { ReportsTodayCard } from "@ai/m24";

import { firstName } from "../lib/account";
import { useAiKey, useKeyNotice } from "../lib/aiKey";
import { keyStep } from "../lib/aiKeyState";
import { useTrackTitles } from "../lib/tracks";
import { coversLine, practisable, practiseCourseLink } from "../lib/courses";
import { countdownLabel, daysUntil, downloadIcs, driveIcs, milestones, nextDrive } from "../lib/goals";
import { JOURNEY, type Stage } from "../lib/journey";
import { jobForDrive } from "../lib/practiceTally";
import { checkpointIds } from "../roadmap";
import {
  GOAL_OPTIONS,
  measuredOverTime,
  practised as answeredIn,
  readGoal,
  thisWeek,
  weeksKept,
  writeGoal,
} from "../lib/practice";
import { AiKeyNotice } from "../ui/AiKeyNotice";
import { PreviewNote } from "../ui/PreviewNote";
import { dayKey, instant } from "../lib/practice";

/* ─────────────────────────── small visual parts ─────────────────────────── */

function greeting(): string {
  const h = new Date().getHours();
  // Not "Up late" (24 Dec audit, A35): a greeting doesn't judge when someone practises.
  if (h < 5) return "Hello";
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <section className={`panel p-6 ${className}`}>{children}</section>;
}

function CardLabel({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-xs font-medium text-ink-faint">
      <Icon name={icon} size={14} />
      {children}
    </p>
  );
}

/** A progress ring. `of` is a count the student chose; nothing is a percentage. */
function Ring({ value, of, size = 88 }: { value: number; of: number; size?: number }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const done = Math.min(value / of, 1);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={done >= 1 ? "var(--color-confirmed)" : "var(--color-brand)"}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - done)}
        style={{ transition: "stroke-dashoffset 600ms var(--ease-out-soft)" }}
      />
    </svg>
  );
}

/** Cumulative count over time, as an area. Honest axes: it starts at the first evidence. */
function Growth({ points }: { points: { date: string; count: number }[] }) {
  const w = 560;
  const h = 120;
  if (points.length < 2) return null;
  const max = Math.max(...points.map((p) => p.count), 1);
  const xs = points.map((_, i) => (i / (points.length - 1)) * w);
  const ys = points.map((p) => h - 8 - (p.count / max) * (h - 24));
  // A step line: a concept is measured from the day it first was, not gradually.
  let line = `M ${xs[0]} ${ys[0]}`;
  for (let i = 1; i < points.length; i++) line += ` H ${xs[i]} V ${ys[i]}`;
  const area = `${line} V ${h} H 0 Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-28 w-full" aria-hidden>
      <defs>
        <linearGradient id="growth-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#growth-fill)" />
      <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const STATE_ORDER: MasteryState[] = ["strong", "adequate", "weak", "emerging"];
const STATE_FILL: Record<string, string> = {
  strong: "bg-mastery-strong",
  adequate: "bg-mastery-ok",
  weak: "bg-mastery-weak",
  emerging: "bg-line-strong",
};


const LIVE_STATUSES = new Set(["live", "paused"]);

/** The gentlest real start: 10 minutes of Practice, hints on, a retry allowed (24 Dec audit, A43; /mock accepts 10
 *  from Mock_Interview_Engine's audit/phase0 on). */
const FIRST_INTERVIEW = "/mock?minutes=10&mode=practice";

/* ────────────────────────────── the cards ─────────────────────────────── */

/**
 * A drive a month out or closer outranks the skill graph's suggestion. Was 14
 * days: a student who told us "Amazon in 21 days" was still sent to a generic
 * first step (good_and_bads #6, 2026-11-22). A month is how far ahead students
 * start preparing for a named drive.
 */
const DRIVE_FIRST_WITHIN_DAYS = 30;

interface Focus {
  eyebrow: string;
  title: ReactNode;
  body: string;
  cta: string;
  to: string;
  icon: IconName;
  why: string;
}

function FocusCard({
  candidate,
  profile,
  sessions,
  className = "",
}: {
  candidate: string;
  profile?: StudentProfile;
  sessions: SessionSummary[];
  className?: string;
}) {
  const resumes = useCandidateResumes(candidate);
  const bottlenecks = useBottlenecks(candidate, false);
  const mastery = useMastery(candidate, false);
  const aiKey = useAiKey(candidate);
  const needsKey = keyStep(aiKey.data);

  const hasResume = (resumes.data?.length ?? 0) > 0;
  const practised = sessions.some(answeredIn);
  const measured = (mastery.data?.totals.measured ?? 0) > 0;
  const blocker = bottlenecks.data?.bottlenecks[0];
  const open = sessions.find((s) => LIVE_STATUSES.has(s.status));
  const planned = sessions.find((s) => s.status === "planned");
  const drive = nextDrive(profile?.drives ?? []);
  const driveDays = drive ? daysUntil(drive.date) : null;
  const driveSoon = drive !== null && driveDays !== null && driveDays <= DRIVE_FIRST_WITHIN_DAYS;
  // The job description they saved for this drive has every kind of round (26 Dec); without one, the
  // company's known format, and without that the setup page.
  const jobs = useSavedJobs(driveSoon ? candidate : undefined);
  const job = drive ? jobForDrive(drive, jobs.data ?? []) : null;
  const driveLink = job
    ? `/mock/for/${job.jd_id}`
    : drive?.company_id && drive.drive_id
      ? `/mock?${new URLSearchParams({ company: drive.company_id, drive: drive.drive_id, label: drive.label })}`
      : "/mock";

  // The order is the argument: what nothing runs without, what is already started, then the
  // deadline, then the first step, then setup, then the skill graph's suggestion.
  let focus: Focus;
  if (needsKey) {
    focus = { ...needsKey, eyebrow: "Do this first", to: "/settings#ai-key", icon: "settings" };
  } else if (open) {
    focus = {
      eyebrow: "In progress",
      title: "Pick up where you left off",
      body: "Your interview is still open. Your answers so far are kept, and the notes come when you finish — or end it early, and you still get them.",
      cta: "Continue the interview",
      to: `/mock/${open.id}`,
      icon: "mic",
      why: `Started ${relativeDays(open.started_at ?? open.created_at)}.`,
    };
  } else if (planned) {
    focus = {
      eyebrow: "Ready when you are",
      title: "Your interview is planned",
      body: "The plan is built — see what you'll be asked, then start. You can remove a part you don't want.",
      cta: "See the plan",
      to: `/mock/${planned.id}/plan`,
      icon: "listChecks",
      why: `Planned ${relativeDays(planned.created_at)}.`,
    };
  } else if (driveSoon && drive) {
    focus = {
      eyebrow: `${drive.label} ${countdownLabel(driveDays!)}`,
      title: (
        <>
          Practise for <span className="text-gradient">{drive.label}</span>
        </>
      ),
      // Copy that agrees with the date (24 Dec audit, A35 and S6's small part): never "a full interview today" the
      // night before, never "close" four weeks out, and no Settings hint once the drive is already here.
      body:
        driveDays === 0
          ? "Your drive is today. A short warm-up at most: you know more than you think."
          : driveDays === 1
            ? "Your drive is tomorrow. One easy round, or rest. Sleep is part of the plan."
            : drive.drive_id
              ? "An interview planned from what this drive asks for: the closest thing to the real one you can sit today."
              : driveDays! <= 14
                ? "Your drive is close. A full interview in its format is the best use of today."
                : `${driveDays} days to go. An interview in its format each week keeps you ready.`,
      cta: "Practise for this drive",
      to: driveLink,
      icon: "building",
      why: "Your nearest drive comes first while it's a month away or closer.",
    };
  } else if (!practised) {
    focus = {
      eyebrow: "Start here",
      title: "Take your first interview",
      body: "10 minutes of practice: hints on, and you can try a question again. You leave with notes on every answer — where your reasoning held, and where it stopped.",
      cta: "Start my first interview",
      to: FIRST_INTERVIEW,
      icon: "mic",
      why: "Nothing has been asked yet — this is the quickest way to see what the platform does.",
    };
  } else if (!hasResume) {
    focus = {
      eyebrow: "Next step",
      title: "Add your resume",
      body: "So the next interview asks about your own projects — and you can see which lines on it you can't defend yet, before a panel finds them.",
      cta: "Upload your resume",
      to: "/resume",
      icon: "document",
      why: "Interviews so far were general. A resume makes them yours.",
    };
  } else if (blocker) {
    focus = {
      eyebrow: "Today's focus",
      title: (
        <>
          Practise <span className="text-gradient">{blocker.name}</span>
        </>
      ),
      body: `It sits underneath ${blocker.blocks} of your weak topics. Fix it first and the rest get easier.`,
      cta: `Practise ${blocker.name}`,
      to: `/mock?${new URLSearchParams({ focus: blocker.concept_id, label: blocker.name })}`,
      icon: "target",
      why: "Chosen from your skill graph: the weak topic underneath the most others.",
    };
  } else {
    focus = {
      eyebrow: "Today's focus",
      title: "Keep your momentum",
      body: "One interview today counts toward your week and gives your skill graph new evidence to work with.",
      cta: "Start an interview",
      to: "/mock",
      icon: "mic",
      why: measured ? "Nothing is blocking you right now." : "Your skill graph needs more answers.",
    };
  }

  // Setup, as actions — each one a link while it is not done. The drive is
  // optional, so it never keeps the checklist open on its own.
  const steps = [
    { done: practised, label: "Take your first interview", to: FIRST_INTERVIEW },
    { done: hasResume, label: "Add your resume", to: "/resume" },
    { done: (profile?.drives.length ?? 0) > 0, label: "Add a drive date", to: "/settings#drives", optional: true },
  ];
  const required = steps.filter((s) => !s.optional);
  const doneCount = steps.filter((s) => s.done).length;
  // Every input to the choice, not only the resumes: the skill graph's
  // suggestion arriving late swapped one focus for another in front of the
  // student. Until then, the card's shape in skeleton rather than a blank box.
  const loading = resumes.isLoading || bottlenecks.isLoading || mastery.isLoading || aiKey.isLoading;

  return (
    <section className={`panel relative overflow-hidden p-7 ${className}`}>
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-brand opacity-[0.16] blur-3xl" />
      {loading && (
        <div aria-hidden className="absolute inset-7">
          <div className="skeleton h-6 w-28 rounded-full" />
          <div className="skeleton mt-5 h-8 w-3/5 rounded-lg" />
          <div className="skeleton mt-4 h-4 w-4/5 rounded" />
          <div className="skeleton mt-2 h-4 w-2/3 rounded" />
          <div className="skeleton mt-7 h-10 w-44 rounded-lg" />
        </div>
      )}
      <div className={`relative ${loading ? "opacity-0" : "page-in"}`}>
        <p className="inline-flex items-center gap-1.5 rounded-full border border-brand-line bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand">
          <Icon name="sparkles" size={13} />
          {focus.eyebrow}
        </p>
        <h2 className="mt-4 text-[1.75rem] leading-tight font-semibold tracking-tight text-ink">{focus.title}</h2>
        <p className="mt-2.5 max-w-xl text-[0.9375rem] leading-relaxed text-ink-soft">{focus.body}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to={focus.to}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-white shadow-glow hover:bg-brand-hover"
          >
            <Icon name={focus.icon} size={16} />
            {focus.cta}
          </Link>
          {blocker && focus.to.includes("focus=") && (
            <Link
              to={`/skills?concept=${encodeURIComponent(blocker.concept_id)}`}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink-soft hover:bg-surface-sunken hover:text-ink"
            >
              See the evidence <Icon name="arrowRight" size={15} />
            </Link>
          )}
        </div>
        <p className="mt-5 flex items-center gap-1.5 text-xs text-ink-faint">
          <Icon name="info" size={13} /> {focus.why}
        </p>

        {required.some((s) => !s.done) && (
          <div className="mt-6 border-t border-line pt-5">
            <p className="text-xs font-medium text-ink-faint">
              Getting set up · {doneCount} of {steps.length} done
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
              {steps.map((step) => (
                <li key={step.label}>
                  <Link
                    to={step.to}
                    aria-disabled={step.done || undefined}
                    className={`flex items-center gap-2 text-sm ${step.done ? "pointer-events-none" : "hover:text-brand"}`}
                  >
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full ${
                        step.done ? "bg-confirmed text-white" : "border border-line-strong text-transparent"
                      }`}
                    >
                      <Icon name="check" size={12} />
                    </span>
                    <span className={step.done ? "text-ink-faint line-through" : "text-ink"}>{step.label}</span>
                    {step.optional && !step.done && <span className="text-xs text-ink-faint">optional</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Before the first interview: what it unlocks, shown rather than five empty
 * cards. Illustrations, labelled as examples, of the three things a student
 * gets back — notes with a status per answer, a skill graph that fills in, a
 * streak.
 */
function WhatYouGetCard() {
  return (
    <Card>
      <CardLabel icon="sparkles">What your first interview unlocks</CardLabel>
      <ul className="mt-5 space-y-5">
        <li>
          <p className="text-sm font-medium text-ink">Notes on every answer</p>
          <p className="mt-0.5 text-xs text-ink-faint">Where your reasoning held, and a word for each answer.</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5" aria-hidden>
            <StatusBadge status="correct" />
            <StatusBadge status="partial" />
            <StatusBadge status="incorrect" />
          </div>
        </li>
        <li>
          <p className="text-sm font-medium text-ink">A skill graph that fills in</p>
          <p className="mt-0.5 text-xs text-ink-faint">Topic by topic, each with your own answer behind it.</p>
          <div className="mt-2.5 space-y-1.5" aria-hidden>
            {[
              // Topics every kind of job is asked about: a sales student was shown "Dynamic programming" (26 Dec).
              ["Introducing yourself", 78, "bg-mastery-strong"],
              ["Explaining a project", 46, "bg-mastery-ok"],
              ["Working in a team", 22, "bg-mastery-weak"],
            ].map(([label, width, fill]) => (
              <div key={label as string} className="flex items-center gap-2 text-xs text-ink-soft">
                <span className="w-32 truncate">{label}</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-sunken">
                  <span className={`block h-full rounded-full ${fill}`} style={{ width: `${width}%` }} />
                </span>
              </div>
            ))}
          </div>
        </li>
        <li>
          <p className="text-sm font-medium text-ink">A week at the pace you choose</p>
          <div className="mt-2.5 flex gap-2" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <span
                key={i}
                className={`h-4 w-4 rounded-full ${i < 3 ? "bg-brand" : "border-2 border-dashed border-line-strong"}`}
              />
            ))}
          </div>
        </li>
      </ul>
      <p className="mt-5 text-[0.6875rem] text-ink-faint">Examples — yours start with your first interview.</p>
    </Card>
  );
}

function HabitCard({
  candidate,
  profile,
  sessions,
}: {
  candidate: string;
  profile?: StudentProfile;
  sessions: SessionSummary[];
}) {
  const saveProfile = useSaveProfile(candidate);
  const [picked, setGoal] = useState<number | null>(null);
  const goal = picked ?? profile?.weekly_goal ?? readGoal();
  // The week the student chose, not a daily streak (24 Dec audit, A37b, the owner's decision): rest days are part
  // of the plan, a missed week is never a failure, and weeks kept only ever add up.
  const week = thisWeek(sessions);
  const kept = weeksKept(sessions, goal);
  const left = Math.max(0, goal - week);

  return (
    <Card>
      <CardLabel icon="calendar">Your week</CardLabel>
      <div className="mt-4 flex items-center gap-2" role="img" aria-label={`${Math.min(week, goal)} of ${goal} practice sessions this week`}>
        {Array.from({ length: goal }, (_, i) => (
          <span
            key={i}
            // A02: a kept week is earned, so its dots take the earned ink; a week under way keeps the brand.
            className={`h-4 w-4 rounded-full ${i < week ? (left === 0 ? "bg-earned" : "bg-brand") : "border-2 border-dashed border-line-strong"}`}
          />
        ))}
        {week > goal && (
          <span className="text-xs font-medium text-ink-soft" data-numeric>
            +{week - goal}
          </span>
        )}
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-ink" data-numeric>
        {Math.min(week, goal)} of {goal}
        <span className="ml-2 text-sm font-normal text-ink-soft">practice sessions</span>
      </p>
      <p className="mt-1 text-sm text-ink-soft">
        {left === 0 ? <span className="font-medium text-earned">Week kept.</span> : `${left} more to keep your week.`}
      </p>
      {kept > 0 && (
        <p className="mt-3 text-sm text-ink" data-numeric>
          <span className="font-semibold">
            {kept} week{kept === 1 ? "" : "s"} kept
          </span>
          <span className="text-ink-faint"> · since you joined</span>
        </p>
      )}

      <div className="mt-5 flex items-center gap-2 border-t border-line pt-4">
        <span className="text-xs text-ink-faint">Sessions a week</span>
        <div className="ml-auto flex gap-1">
          {GOAL_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={goal === option}
              onClick={() => {
                setGoal(option);
                writeGoal(option);
                saveProfile.mutate({ weekly_goal: option });
              }}
              className={`h-7 min-w-7 rounded-md px-2 text-xs font-medium ${
                goal === option ? "bg-brand text-white" : "text-ink-soft hover:bg-surface-sunken"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-faint">Rest days are part of the plan. A missed week takes nothing away.</p>
    </Card>
  );
}

/**
 * 2026-12-09: three small cards under the focus row — the week against the
 * student's own goal, what is coming up, and the week's days as bars. Only
 * things the platform really knows: interview counts and the student's own
 * drives. No score and no percentage; see Ring above.
 */

const MODE_LABEL: Record<string, string> = {
  practice: "Practice",
  mock: "Mock",
  real_drive: "Real drive",
  final_boss: "Final boss",
};

/**
 * How the last interview went — the reason to come back, so it sits second
 * only to the next action. How its answers went (M06's statuses, the same
 * badge the notes and My answers show), the weakest topic as a one-click
 * focused interview, and the two before it.
 *
 * 2026-10-24: statuses, not bands. A band waited on M13's marking ("still
 * being marked") and could call an answer Strong that the notes call
 * Incorrect; the status is there the moment the interview ends.
 */
/**
 * The one thing to fix, from the last interview (2026-12-10). Feedback that
 * names one thing is what makes a student come back (Things_Learned: setup
 * completion is not first value), and it used to sit fifteen hundred pixels
 * down, inside "Your last interview". Here it is near the top: the topic, the
 * student's own words, and the fix — all from the notes, nothing new. Nothing
 * at all when every answer held or the notes are not ready.
 */
function OneThingCard({ sessions, className = "" }: { sessions: SessionSummary[]; className?: string }) {
  const last = sessions.find((s) => s.status === "ended" && s.kind !== "drill" && answeredIn(s));
  const report = useReport(last?.id);
  const q = weakestAnswer(report.data?.questions ?? []);
  const name = q ? topicName(q) : null;
  if (!last || !q || !name) return null;

  const gap = q.writeup?.gaps[0];
  const wrong = q.went_wrong?.[0];
  const said = (gap?.evidence || wrong?.said || "").trim();
  const what = gap?.point || wrong?.why || q.status_detail || q.writeup?.headline || "";
  const fix = gap?.fix || q.writeup?.correction || q.writeup?.next_steps[0] || q.study?.[0] || "";

  return (
    <section className={`panel relative overflow-hidden p-7 ${className}`}>
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-faint">
            <Icon name="target" size={15} className="text-brand" />
            From your last interview · {MODE_LABEL[last.mode] ?? last.mode} ·{" "}
            {relativeDays(last.ended_at ?? last.created_at)}
          </p>
          <h2 className="mt-3 text-[1.5rem] leading-tight font-semibold tracking-tight text-ink">
            One thing to fix: <span className="text-brand">{name}</span>
          </h2>
          <div className="mt-3">
            <StatusBadge status={q.status!} />
          </div>
          {what && <p className="mt-3 max-w-lg text-[0.9375rem] leading-relaxed text-ink-soft">{what}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Link
              to={`/mock?${new URLSearchParams({ focus: q.concept_id!, label: name })}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-on-brand hover:bg-brand-hover"
            >
              <Icon name="refresh" size={15} /> Practise {name} again
            </Link>
            <Link
              to={`/mock/${last.id}/report`}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-ink-soft hover:bg-surface-sunken hover:text-ink"
            >
              Read the notes <Icon name="arrowRight" size={14} />
            </Link>
          </div>
        </div>

        {(said || fix) && (
          <div className="space-y-5 lg:border-l lg:border-line lg:pl-7">
            {said && (
              <div>
                <p className="text-xs font-medium text-ink-faint">You said</p>
                <p className="mt-2 text-lg leading-relaxed text-ink">
                  <span className="said">{said}</span>
                </p>
              </div>
            )}
            {fix && (
              <div>
                <p className="text-xs font-medium text-ink-faint">The fix</p>
                <p className="mt-2 border-l-2 border-brand pl-3 text-[0.9375rem] leading-relaxed text-ink">{fix}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function LastInterviewCard({ sessions, className = "" }: { sessions: SessionSummary[]; className?: string }) {
  // Interviews with answers: an empty one hid the last real one, and a drill that never loaded was
  // listed as an earlier interview (21 Dec live run, #134).
  const finished = sessions.filter((s) => s.status === "ended" && s.kind !== "drill" && answeredIn(s));
  const last = finished[0];
  const report = useReport(last?.id);
  const earlier = sessions.filter((s) => s.id !== last?.id && answeredIn(s)).slice(0, 2);

  const questions = report.data?.questions ?? [];
  const counts = STATUS_ORDER.filter((status) => status !== "not_reached")
    .map((status) => ({ status, n: questions.filter((q) => q.status === status).length }))
    .filter((c) => c.n > 0);
  const weakest = weakestAnswer(questions);
  const weakName = weakest ? topicName(weakest) : null;

  return (
    <Card className={className}>
      <div className="flex items-center justify-between">
        <CardLabel icon="clock">Your last interview</CardLabel>
        <Link to="/history" className="text-xs font-medium text-brand">
          All interviews
        </Link>
      </div>

      {!last ? (
        <p className="mt-5 text-sm text-ink-soft">Your notes appear here when you finish an interview.</p>
      ) : (
        <>
          <p className="mt-3 text-lg font-semibold text-ink">
            {MODE_LABEL[last.mode] ?? last.mode} · {relativeDays(last.ended_at ?? last.created_at)}
          </p>
          <p className="mt-0.5 text-xs text-ink-faint">
            {report.data
              // A07: the length on its own, never a fraction of the chosen one ("2 of 10 min" reads as a mark).
              ? `${count(questions.length, "question")} · ${formatMinutes(Math.max(1, Math.round(report.data.minutes_used)))}`
              : "Reading the notes…"}
          </p>
          {counts.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {counts.map((c) => (
                <StatusBadge key={c.status} status={c.status} count={c.n} />
              ))}
            </div>
          )}
          {report.data && counts.length === 0 && (
            <p className="mt-3 text-xs text-ink-soft">No answers to look back on in this one.</p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Link
              to={`/mock/${last.id}/report`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm font-medium text-ink hover:border-brand-line"
            >
              Read the notes <Icon name="arrowRight" size={14} />
            </Link>
            {weakest && weakName && (
              <Link
                to={`/mock?${new URLSearchParams({ focus: weakest.concept_id!, label: weakName })}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-brand hover:bg-brand-soft"
              >
                <Icon name="refresh" size={14} /> Practise {weakName} again
              </Link>
            )}
          </div>
        </>
      )}

      {earlier.length > 0 && (
        <ul className="mt-5 space-y-0.5 border-t border-line pt-3">
          {earlier.map((s) => {
            const done = s.status === "ended" || s.status === "aborted";
            return (
              <li key={s.id}>
                <Link
                  to={done ? `/mock/${s.id}/report` : `/mock/${s.id}`}
                  className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-sunken"
                >
                  <Icon name={s.kind === "drill" ? "zap" : "mic"} size={14} className="shrink-0 text-ink-faint" />
                  <span className="min-w-0 flex-1 truncate text-ink-soft">
                    {s.kind === "drill" ? "Defend drill" : `${MODE_LABEL[s.mode] ?? s.mode} · ${s.requested_minutes} min`}
                  </span>
                  <span className="shrink-0 text-xs text-ink-faint">{relativeDays(s.created_at)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function GrowthCard({ candidate, className = "" }: { candidate: string; className?: string }) {
  const mastery = useMastery(candidate, false);
  const trajectory = useTrajectory(candidate);
  const points = useMemo(() => measuredOverTime(trajectory.data?.series ?? []), [trajectory.data]);
  const rows = mastery.data?.measured ?? [];
  const counts = STATE_ORDER.map((state) => ({ state, n: rows.filter((r) => r.state === state).length }));
  const total = counts.reduce((a, b) => a + b.n, 0);

  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <CardLabel icon="graph">Your skill graph</CardLabel>
          <p className="mt-3 flex items-baseline gap-2">
            {/* The legend's own total, not `totals.measured`: that counts a
                topic moved only by its neighbours' answers, which the legend
                (rightly) has no colour for, and 15 above 14 read as a bug. */}
            <span className="text-4xl font-semibold tracking-tight text-ink" data-numeric>
              {mastery.data ? total : "—"}
            </span>
            <span className="text-sm text-ink-faint">
              of {mastery.data?.totals.in_ontology ?? "—"} topics shown so far
            </span>
          </p>
        </div>
        <Link to="/skills" className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-brand">
          Open <Icon name="arrowRight" size={15} />
        </Link>
      </div>

      {/* The line needs two days to compare; with one it drew a flat line and
          a spike at the edge, which read as a broken chart. */}
      {points.length >= 2 && (
        <div className="mt-4">
          <Growth points={points} />
          <p className="mt-1 flex justify-between text-[0.6875rem] text-ink-faint">
            <span>{relativeDays(points[0]!.date)}</span>
            <span>topics with your answers behind them, over time</span>
          </p>
        </div>
      )}
      {total === 0 && (
        <p className="mt-6 rounded-lg border border-line p-6 text-center text-sm text-ink-faint">
          It fills in as your answers are marked — every topic here has one of your answers behind it.
        </p>
      )}

      {total > 0 && (
        <div className="mt-5">
          <div className="flex h-2 overflow-hidden rounded-full bg-surface-sunken">
            {counts.map(
              ({ state, n }) =>
                n > 0 && (
                  <span key={state} className={STATE_FILL[state]} style={{ width: `${(n / total) * 100}%` }} />
                ),
            )}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-soft">
            {counts.map(({ state, n }) => (
              <li key={state} className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${STATE_FILL[state]}`} />
                {STATE_LABEL[state]} <span className="text-ink-faint" data-numeric>{n}</span>
              </li>
            ))}
            <li className="flex items-center gap-1.5 text-ink-faint">
              <span className="h-2 w-2 rounded-full border border-dashed border-line-strong" />
              not tested {(mastery.data?.totals.in_ontology ?? 0) - total}
            </li>
          </ul>
        </div>
      )}
    </Card>
  );
}

function CountdownCard({ profile }: { profile?: StudentProfile }) {
  const drive = nextDrive(profile?.drives ?? []);
  const later = (profile?.drives ?? []).filter((d) => d !== drive && daysUntil(d.date) >= 0).slice(0, 2);
  if (!drive) {
    return (
      <Card>
        <CardLabel icon="calendar">Next drive</CardLabel>
        <p className="mt-4 text-lg leading-snug font-semibold text-ink">Got a drive coming up?</p>
        <p className="mt-1.5 text-sm text-ink-soft">Add its date and Today counts down to it, and puts it first when it's close.</p>
        <Link to="/settings#drives" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand">
          <Icon name="plus" size={15} /> Add a drive
        </Link>
      </Card>
    );
  }
  const days = daysUntil(drive.date);
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <CardLabel icon="calendar">Next drive</CardLabel>
        <button
          type="button"
          onClick={() => downloadIcs(`${drive.label.replace(/\W+/g, "-")}.ics`, driveIcs(drive, `${window.location.origin}/mock`))}
          className="text-xs font-medium text-brand"
        >
          Add to calendar
        </button>
      </div>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="text-4xl font-semibold tracking-tight text-ink" data-numeric>
          {days}
        </span>
        <span className="text-sm text-ink-faint">{days === 1 ? "day" : "days"} to go</span>
      </p>
      <p className="mt-1 truncate text-sm font-medium text-ink">{drive.label}</p>
      <p className="text-xs text-ink-faint">
        {new Date(`${drive.date}T00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
      </p>
      {later.length > 0 && (
        <ul className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-ink-soft">
          {later.map((d) => (
            <li key={`${d.label}-${d.date}`} className="flex justify-between gap-2">
              <span className="truncate">{d.label}</span>
              <span className="shrink-0 text-ink-faint">{countdownLabel(daysUntil(d.date))}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MilestonesCard({ candidate, sessions }: { candidate: string; sessions: SessionSummary[] }) {
  const mastery = useMastery(candidate, false);
  const solid = (mastery.data?.measured ?? []).filter((r) => r.state === "adequate" || r.state === "strong").length;
  const all = milestones(sessions, solid);
  const earned = all.filter((m) => m.earned);
  const next = all.find((m) => !m.earned);
  return (
    <Card>
      <CardLabel icon="star">Milestones</CardLabel>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Earned">
        {all.map((m) => (
          <li
            key={m.id}
            title={m.earned ? `${m.title} — ${m.detail}` : `Not yet: ${m.detail}`}
            className={`grid h-10 w-10 place-items-center rounded-xl ${
              // A02: earned ink, not "Partly correct"'s amber.
              m.earned ? "bg-earned-soft text-earned" : "border border-dashed border-line text-ink-faint/60"
            }`}
          >
            <Icon name={m.earned ? "star" : "minus"} size={16} />
            <span className="sr-only">{m.earned ? `${m.title}, earned` : `${m.title}, not yet`}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-ink">
        {earned.length === 0 ? "Your first interview earns the first one." : `${earned.length} of ${all.length} earned`}
        {earned.length > 0 && <span className="text-ink-faint"> · latest: {earned[earned.length - 1]!.title}</span>}
      </p>
      {next?.progress && (
        <div className="mt-3">
          <p className="flex justify-between text-xs text-ink-faint">
            <span>Next: {next.title}</span>
            <span data-numeric>
              {next.progress[0]}/{next.progress[1]}
            </span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-sunken">
            <div className="h-full rounded-full bg-brand" style={{ width: `${(next.progress[0] / next.progress[1]) * 100}%` }} />
          </div>
        </div>
      )}
    </Card>
  );
}

/** The week's cohort, last and slim: social proof supports; it never leads. */
function TogetherStrip() {
  const cohort = useCohortStats();
  const [shared, setShared] = useState<string | null>(null);
  const invite = async () => {
    const text = "I'm practising placement interviews here — mock interviews that follow up like a real panel. Join me:";
    const url = window.location.origin;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Practise with me", text, url });
        setShared("Sent");
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setShared("Link copied");
      }
    } catch {
      setShared(null);
    }
  };
  const n = cohort.data?.students_this_week ?? 0;
  return (
    <section className="panel flex flex-wrap items-center gap-x-5 gap-y-3 px-6 py-4 lg:col-span-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface-sunken text-ink-soft">
        <Icon name="users" size={16} />
      </span>
      {/* basis-64: on a phone the button wraps under the sentence rather than
          squeezing it into a one-word column. */}
      <p className="min-w-0 flex-1 basis-64 text-sm text-ink">
        {cohort.data && n > 0 ? (
          <>
            <span className="font-semibold" data-numeric>
              {n} student{n === 1 ? "" : "s"}
            </span>{" "}
            practised this week · {cohort.data.interviews_this_week} interview
            {cohort.data.interviews_this_week === 1 ? "" : "s"}
            <span className="text-ink-faint"> · counts only, never names</span>
          </>
        ) : (
          "Be the first to practise this week."
        )}
      </p>
      <button
        type="button"
        onClick={invite}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:border-brand-line"
      >
        <Icon name="send" size={14} />
        {shared ?? "Invite a friend to practise"}
      </button>
    </section>
  );
}

/** One line, above everything, when something is stopping the loop. */
/**
 * This semester's courses, each a practice on what its syllabus teaches
 * (2026-10-13). The welcome step promises it ("each course you tick gets its
 * own practice on Today"); this card is what keeps that promise. It shows only
 * courses whose syllabus maps to concepts, so every button here plans a real
 * interview, and nothing at all for a student who has not said their semester.
 */
function CoursesCard({ profile, className = "" }: { profile?: StudentProfile; className?: string }) {
  const curriculum = useCurriculum(profile?.curriculum_id || null);
  const courses = practisable(curriculum.data, profile?.courses ?? []);
  if (!profile?.curriculum_id || profile.semester === null || courses.length === 0) return null;
  return (
    <Card className={className}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <CardLabel icon="layers">Semester {profile.semester} · your courses</CardLabel>
          <p className="mt-2 text-sm text-ink-soft">
            Practise one, and every question is on what its syllabus teaches.
          </p>
        </div>
        <Link to="/settings#courses" className="shrink-0 text-sm font-medium text-brand">
          Edit
        </Link>
      </div>
      {/* Lists are rows, not cards inside a card (24 Dec audit, A05): one course a hairline row, what it covers
          beside it, and Practise at the end. */}
      <ul className="mt-4 border-t border-line">
        {courses.slice(0, 6).map((course) => (
          <li key={course.code} className="border-b border-line last:border-b-0">
            <Link
              to={practiseCourseLink(course)}
              className="group flex items-center gap-4 py-3 hover:text-brand"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink group-hover:text-brand">{course.title}</span>
                <span className="mt-0.5 block truncate text-xs text-ink-soft">{coversLine(course)}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-brand">
                Practise <Icon name="arrowRight" size={13} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Nudges({ candidate, profile }: { candidate: string; profile?: StudentProfile }) {
  const consent = usePracticeConsent(candidate);
  if (consent.isLoading || !profile) return null;
  if (!consent.data) {
    return (
      <Link
        to="/settings#privacy"
        className="mt-6 flex items-center gap-3 rounded-xl border border-reported-line bg-reported-soft px-4 py-3 text-sm text-ink hover:border-reported"
      >
        <Icon name="info" size={17} className="shrink-0 text-reported" />
        <span className="flex-1">
          <span className="font-medium">Your progress isn't being remembered</span>
          <span className="text-ink-soft"> — your skill graph won't fill in until you turn it on.</span>
        </span>
        <Icon name="arrowRight" size={15} />
      </Link>
    );
  }
  if (!profile.onboarded_at) {
    return (
      <Link
        to="/welcome"
        className="mt-6 flex items-center gap-3 rounded-xl border border-brand-line bg-brand-soft px-4 py-3 text-sm text-ink hover:border-brand"
      >
        <Icon name="sparkles" size={17} className="shrink-0 text-brand" />
        <span className="flex-1">
          <span className="font-medium">Tell us what you're preparing for</span>
          <span className="text-ink-soft"> — your role, semester, courses and drive dates, in a minute or two.</span>
        </span>
        <Icon name="arrowRight" size={15} />
      </Link>
    );
  }
  if (profile.semester === null && profile.year !== "Graduated" && !profile.branch) {
    // Onboarded before courses existed (2026-10-13): one line, once, not the
    // whole welcome again.
    return (
      <Link
        to="/settings#profile"
        className="mt-6 flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink hover:border-brand-line"
      >
        <Icon name="layers" size={17} className="shrink-0 text-brand" />
        <span className="flex-1">
          <span className="font-medium">Add your semester</span>
          <span className="text-ink-soft"> — and practise each of your courses from here.</span>
        </span>
        <Icon name="arrowRight" size={15} />
      </Link>
    );
  }
  return null;
}

/* ───────────────────────── staff: their own work first ──────────────────── */

function QueueCard({
  icon,
  count,
  label,
  one,
  sub,
  to,
  loading,
}: {
  icon: IconName;
  count: number | null;
  label: string;
  /** The label when the count is exactly one ("disputed mark"). */
  one?: string;
  sub: string;
  to: string;
  loading: boolean;
}) {
  const waiting = (count ?? 0) > 0;
  return (
    <Link to={to} className="panel group flex items-start gap-4 p-5 hover:border-brand-line">
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
          waiting ? "bg-reported-soft text-reported" : "bg-surface-sunken text-ink-faint"
        }`}
      >
        <Icon name={icon} size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tracking-tight text-ink" data-numeric>
            {loading ? "—" : count ?? "—"}
          </span>
          <span className="text-sm font-medium text-ink">{count === 1 && one ? one : label}</span>
        </span>
        <span className="mt-0.5 block text-xs text-ink-faint">{waiting ? sub : "Nothing waiting."}</span>
      </span>
      <Icon name="arrowRight" size={16} className="mt-1 text-ink-faint group-hover:text-brand" />
    </Link>
  );
}

/** Admin-only queues, in their own component so nobody else sends the requests. */
function AdminQueues() {
  const disputes = useDisputeQueue();
  const outbox = useOutbox();
  const stuck = Object.values(outbox.data?.channels ?? {}).reduce((sum, c) => sum + c.stuck, 0);
  return (
    <>
      <QueueCard
        icon="scales"
        count={disputes.data?.open ?? null}
        label="disputed marks"
        one="disputed mark"
        sub="Students asked for a mark to be looked at again."
        to="/disputes"
        loading={disputes.isLoading}
      />
      <QueueCard
        icon="send"
        count={outbox.data ? stuck : null}
        label="stuck in the outbox"
        sub="Marks that haven't reached the skill graph yet."
        to="/outbox"
        loading={outbox.isLoading}
      />
    </>
  );
}

interface ReviewProgress {
  tracks: Record<string, { approved: number; pending: number; rejected: number }>;
  totals: { approved: number; pending: number; rejected: number };
}

/** M05's question-review counts (FR-5.6), for whoever may review. */
function useReviewProgress() {
  return useQuery({
    queryKey: ["m05-review", "progress"],
    queryFn: () => api.get<ReviewProgress>("/v1/review/progress"),
    retry: 0,
  });
}

/**
 * A reviewer's Today (2026-10-14): faculty and seniors who review drafted
 * questions land on that work, not on the student tour of the platform. The
 * queue first, then how far each track has got.
 */
function ReviewerHome() {
  const progress = useReviewProgress();
  const trackTitle = useTrackTitles();
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const tracks = Object.entries(progress.data?.tracks ?? {}).sort((a, b) => b[1].pending - a[1].pending);
  return (
    <>
      <header>
        <p className="text-sm text-ink-faint">{today}</p>
        <h1 className="mt-1 text-title font-semibold text-ink">{greeting()}.</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">
          Each question you approve starts counting for students' scores and skill graphs.
        </p>
      </header>
      <div className="stagger mt-7 grid items-start gap-4 md:grid-cols-2">
        <QueueCard
          icon="listChecks"
          count={progress.data?.totals.pending ?? null}
          label="drafted questions to review"
          one="drafted question to review"
          sub="Read the question and its answer key, then approve, edit or reject it."
          to="/questions/review"
          loading={progress.isLoading}
        />
        <section className="panel p-5">
          <CardLabel icon="chart">By track</CardLabel>
          {progress.isError ? (
            <p className="mt-3 text-sm text-ink-soft">The question bank did not answer.</p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm">
              {tracks.map(([name, row]) => (
                <li key={name} className="flex items-baseline justify-between gap-3">
                  <span className="text-ink">{trackTitle(name)}</span>
                  <span className="text-xs text-ink-faint" data-numeric>
                    {row.approved} approved · {row.pending} to review
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function StaffHome({ admin }: { admin: boolean }) {
  const reports = useReviewQueue();
  const claims = useClaimReports(false);
  const questions = useReviewProgress();
  const cohort = useCohortStats();
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  return (
    <>
      <header>
        <p className="text-sm text-ink-faint">{today}</p>
        <h1 className="mt-1 text-title font-semibold text-ink">{greeting()}.</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">Here's what is waiting for you.</p>
      </header>

      <div className="stagger mt-7 grid gap-4 md:grid-cols-2">
        <QueueCard
          icon="document"
          count={reports.data?.length ?? null}
          label="experience reports to review"
          one="experience report to review"
          sub="Students' post-drive reports waiting before they reach company pages."
          to="/review"
          loading={reports.isLoading}
        />
        <QueueCard
          icon="alert"
          count={claims.data?.length ?? null}
          label="reported claims"
          one="reported claim"
          sub="Facts on company pages that students say are wrong."
          to="/review"
          loading={claims.isLoading}
        />
        <QueueCard
          icon="listChecks"
          count={questions.data?.totals.pending ?? null}
          label="drafted questions to review"
          one="drafted question to review"
          sub="A question counts for scoring only after a person approves it."
          to="/questions/review"
          loading={questions.isLoading}
        />
        {admin && <AdminQueues />}
      </div>

      <section className="panel mt-4 flex flex-wrap items-center gap-x-8 gap-y-3 px-6 py-4">
        <CardLabel icon="users">This week on the platform</CardLabel>
        <p className="text-sm text-ink">
          <span className="font-semibold" data-numeric>
            {cohort.data?.students_this_week ?? "—"}
          </span>{" "}
          {cohort.data?.students_this_week === 1 ? "student" : "students"} practised ·{" "}
          <span className="font-semibold" data-numeric>
            {cohort.data?.interviews_this_week ?? "—"}
          </span>{" "}
          {cohort.data?.interviews_this_week === 1 ? "interview" : "interviews"}
        </p>
        <span className="text-xs text-ink-faint">Counts only — never one student's record.</span>
      </section>

      <Platform staff />
    </>
  );
}

/* ───────────────────────── the platform, compact ───────────────────────── */

const STAGE_ICON: Record<string, IconName> = {
  M01: "document",
  M02: "listChecks",
  M05: "filter",
  M06: "mic",
  M13: "target",
  M04: "graph",
  M15: "building",
  M16: "calendar",
};

function StageTile({ stage, link = true }: { stage: Stage; link?: boolean }) {
  const inner = (
    <>
      <span
        aria-hidden
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
          stage.kind === "ui" ? "bg-brand-soft text-brand" : "bg-surface-sunken text-ink-faint"
        }`}
      >
        <Icon name={STAGE_ICON[stage.module] ?? "layers"} size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-ink">{stage.title}</span>
          {stage.kind !== "ui" && (
            <span className="shrink-0 text-[0.625rem] text-ink-faint">
              {stage.kind === "planned" ? "planned" : "service"}
            </span>
          )}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-xs text-ink-faint">{stage.blurb}</span>
      </span>
    </>
  );
  if (stage.to && link) {
    return (
      <Link to={stage.to} className="panel flex min-w-0 items-center gap-3 p-3.5 hover:border-brand-line">
        {inner}
      </Link>
    );
  }
  return (
    <div
      className={`flex min-w-0 items-center gap-3 rounded-panel p-3.5 ${
        stage.kind === "planned" ? "border border-dashed border-line" : `panel${link ? " opacity-80" : ""}`
      }`}
    >
      {inner}
    </div>
  );
}

/**
 * The platform, module by module. For staff it describes what students get
 * and links nowhere: every tile opened a student's own page, which has nothing
 * for someone who is nobody's candidate (2026-10-13).
 */
function Platform({ staff = false }: { staff?: boolean }) {
  return (
    <section className="mt-10">
      <h2 className="text-sm font-medium text-ink-soft">{staff ? "What students get" : "Everything on the platform"}</h2>
      {/* grid-cols-1 is minmax(0, 1fr): without a template the column is as
          wide as the longest one-line description, wider than a phone. */}
      <div className="stagger mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {JOURNEY.map((stage) => (
          <StageTile key={stage.module} stage={stage} link={!staff} />
        ))}
      </div>
      <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-faint">
        <span className="flex items-center gap-1.5">
          <Icon name="shield" size={13} /> Every fact shows its source
        </span>
        <span className="flex items-center gap-1.5">
          <Icon name="scales" size={13} /> Not measured is never zero
        </span>
        <span className="flex items-center gap-1.5">
          <Icon name="layers" size={13} /> A missing module says so, by name
        </span>
        <Link to="/system" className="font-medium text-brand">
          System status →
        </Link>
      </p>
    </section>
  );
}

/* ─────────────────────────────── the page ─────────────────────────────── */

/**
 * The More fold (24 Dec audit, A34): Today in AI, courses, the goal, the skill graph, the question bank and the
 * cohort, under the student's own next step. Closed for a student's first seven days, open after; once the
 * student opens or closes it, that choice is kept.
 */
const MORE_KEY = "wp:today-more";
function MoreFold({ sessions, owner, children }: { sessions: SessionSummary[]; owner: string | null; children: ReactNode }) {
  // Per student: on a shared computer one student's "open" opened the next student's first day (final walk).
  const key = `${MORE_KEY}:${owner ?? "guest"}`;
  const first = sessions.reduce<number | null>((min, s) => {
    const t = s.started_at ? Date.parse(s.started_at) : NaN;
    return Number.isFinite(t) && (min === null || t < min) ? t : min;
  }, null);
  const settled = first !== null && Date.now() - first > 7 * 86_400_000;
  const [open, setOpen] = useState<boolean>(() => {
    try {
      const kept = localStorage.getItem(key);
      if (kept === "open") return true;
      if (kept === "closed") return false;
    } catch {
      /* storage blocked: fall back to the default */
    }
    return settled;
  });
  return (
    <details
      className="mt-7"
      open={open}
      onToggle={(e) => {
        const now = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(now);
        try {
          localStorage.setItem(key, now ? "open" : "closed");
        } catch {
          /* fine: it just isn't remembered */
        }
      }}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 border-t border-line pt-5 text-sm font-medium text-ink-soft hover:text-ink">
        <Icon name={open ? "chevronUp" : "chevronDown"} size={15} />
        {open ? "Less" : "More: Today in AI, your courses, your goal, your skill graph and question bank"}
      </summary>
      <div className="mt-5 space-y-5">{children}</div>
    </details>
  );
}

function TodayInAiCard() {
  const edition = useEdition(null);
  const latest = edition.data;
  const lead = latest?.cards.find((card) => !card.withdrawn);
  const date = latest && new Intl.DateTimeFormat(undefined, {
    day: "numeric", month: "short", timeZone: "UTC",
  }).format(new Date(latest.date));

  return (
    <section aria-labelledby="today-in-ai" className="panel flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
      <div className="min-w-0">
        <h2 id="today-in-ai" className="text-sm font-semibold text-ink">Today in AI</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {lead ? <>{date} edition · {lead.headline}</> : edition.isPending ? "Loading the latest briefing…" : edition.isError ? "Today's briefing isn't answering right now. It comes back by itself." : "Browse the AI research briefings."}
        </p>
      </div>
      <Link to={m09Paths.today()} className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-brand hover:underline">
        Open briefing <span className="sr-only"> for Today in AI</span>
      </Link>
    </section>
  );
}

export function Home() {
  const session = useSession();
  const candidate = candidateIdOf(session);
  const profile = useProfile(candidate);
  const history = useHistory(120, Boolean(candidate));
  const aiKeyNotice = useKeyNotice(candidate);
  // The card below asks for a key that stops the work, unless a failed read has taken its place.
  const keyInCard = keyStep(useAiKey(candidate).data) !== null && !history.isError;
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  if (!candidate) {
    if (isStaff(session) || session?.role === "admin") return <StaffHome admin={session?.role === "admin"} />;
    if (session?.role === "reviewer") return <ReviewerHome />;
    return (
      <header>
        <p className="text-sm text-ink-faint">{today}</p>
        <h1 className="mt-1 text-title font-semibold text-ink">{greeting()}.</h1>
        <Platform />
      </header>
    );
  }

  // A roadmap checkpoint is learning, not a mock interview: Today's sessions are the interviews.
  const hidden = checkpointIds();
  const sessions = (history.data ?? []).filter((s) => !hidden.has(s.id));
  // Started is enough to leave the first-run layout: an open interview is "Pick up where you left off".
  const practised = sessions.some((s) => s.started_at);
  const name = firstName(profile.data?.display_name || session?.name);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-faint">{today}</p>
          <h1 className="mt-1 text-title font-semibold text-ink">
            {greeting()}
            {name && name !== "Demo" && name !== "New" ? `, ${name}` : ""}.
          </h1>
        </div>
        {/* A quick start for people who already know the way, on a laptop
            only: the focus card has the button a new student needs, and a
            phone has the Interview tab in thumb reach. */}
        {/* A quiet link, not a second filled button: the next-step card holds the page's one primary action
            (24 Dec audit, A34). */}
        {practised && (
          <Link
            to="/mock"
            className="hidden items-center gap-1.5 text-sm font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline lg:inline-flex"
          >
            <Icon name="plus" size={15} />
            New interview
          </Link>
        )}
      </header>

      {/* 2026-12-21: the early-preview note while juniors test (VITE_PREVIEW_NOTE); nothing without it. */}
      <PreviewNote className="mt-5" />
      <TourOffer />

      {/* M16: a talk waiting is the most personal thing on the page, so it
          comes first; nothing at all when there is none. */}
      <CounselNudge className="mt-5" />

      {/* One line at a time. An interview that will not run comes first; the others wait for it. */}
      {keyInCard ? null : aiKeyNotice ? (
        <AiKeyNotice candidate={candidate} className="mt-6" />
      ) : (
        <Nudges candidate={candidate} profile={profile.data} />
      )}
      {/* Today in AI moved into the More fold, below the student's own next step (24 Dec audit, A34). Warnings
          (the key, the nudges, a talk waiting) stay above and never fold. */}

      {history.isLoading ? (
        <SkeletonCards label="Loading your day" cards={3} className="mt-7" />
      ) : history.isError ? (
        // A91 (24 Dec audit): a failed read is not a first day. Without the history Today can't say what's
        // next or how the week stands, so it says that, and shows only what doesn't depend on it.
        <div className="mt-7 grid items-start gap-5 lg:grid-cols-3">
          <ServiceDown
            className="lg:col-span-3"
            feature="Your interviews"
            title="Your interviews didn't load just now"
            stillWorks="Today can't show your week or your next step until they do. Nothing is lost, and your courses and drive are below."
            onRetry={() => history.refetch().then((r) => !r.isError)}
          />
          {/* The goal and the drive share a row, so a lone drive card leaves no two empty columns (live walk). */}
          <GoalsTodayCard className={nextDrive(profile.data?.drives ?? []) ? "lg:col-span-2" : "lg:col-span-3"} />
          {nextDrive(profile.data?.drives ?? []) && <CountdownCard profile={profile.data} />}
          <CoursesCard profile={profile.data} className="lg:col-span-3" />
        </div>
      ) : !practised ? (
        // First run (24 Dec audit, A34): only the next step and the week. The rest waits in a closed fold.
        <>
          <div className="stagger mt-7 grid items-start gap-5 lg:grid-cols-3">
            <FocusCard candidate={candidate} profile={profile.data} sessions={sessions} className="lg:col-span-2" />
            <WhatYouGetCard />
          </div>
          <MoreFold sessions={sessions} owner={candidate}>
            <TodayInAiCard />
            {/* A goal set before the first interview: what it asks next. Nothing when there is no goal. */}
            <GoalsTodayCard />
            <CoursesCard profile={profile.data} />
            <TogetherStrip />
          </MoreFold>
        </>
      ) : (
        // Returning: action · habit, then feedback · deadline, then progress ·
        // rewards, then the week's cohort. Same order down a phone.
        // Round 3 (2026-12-10): the week row ("This week", "Coming up", "Weekly progress") is gone -
        // each fact was already on the page once, in the streak card and the drive card - and cards
        // keep their own height (items-start) instead of stretching into empty boxes.
        // Returning (24 Dec audit, A34): the next step; the week and what's coming up beside it; the one thing
        // from the last session; then everything else in a More fold, closed for the first seven days.
        <>
          <div className="stagger mt-7 grid items-start gap-5 lg:grid-cols-3">
            <FocusCard candidate={candidate} profile={profile.data} sessions={sessions} className="lg:col-span-2" />
            <div className="space-y-5">
              <HabitCard candidate={candidate} profile={profile.data} sessions={sessions} />
              {/* The drive once on the page, under "Coming up". */}
              <CountdownCard profile={profile.data} />
            </div>
            {/* From your last session: the one thing to fix. */}
            <OneThingCard sessions={sessions} className="lg:col-span-3" />
            {/* 2026-12-03: the fortnight's report while it is under a week old (M24); nothing otherwise. */}
            <ReportsTodayCard className="lg:col-span-3" />
          </div>
          <MoreFold sessions={sessions} owner={candidate}>
            <TodayInAiCard />
            <CoursesCard profile={profile.data} />
            <GoalsTodayCard />
            {/* Two stacks, not two rows (21 Dec live run, #39). */}
            <div className="grid items-start gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <LastInterviewCard sessions={sessions} />
                <GrowthCard candidate={candidate} />
              </div>
              <div className="space-y-5">
                <QuestionBankCard name={profile.data?.display_name || session?.name || undefined} />
                <MilestonesCard candidate={candidate} sessions={sessions} />
              </div>
            </div>
            <TogetherStrip />
          </MoreFold>
        </>
      )}
    </>
  );
}
