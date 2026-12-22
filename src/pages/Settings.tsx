/**
 * Settings — the student's own record, and their rights over it.
 *
 * Before 2026-10-04 there was nowhere to put a name (so the greeting was
 * anonymous), the weekly goal lived in one browser, consent had no home, and
 * M04's export and delete endpoints had no screen behind them — FR-4.18's
 * rights existed only for someone with `curl`. Everything here saves to M04's
 * profile and consent tables, so it is the same on every device.
 *
 * Delete is the one place a confirmation asks for typing: it is the hard
 * delete (every module removes its rows, and the numbers cannot come back), and a
 * button that does that on one click is how somebody loses a semester. Until
 * 2026-12-10 it asked M04 alone, and every answer, mark and resume stayed
 * where it was; `lib/erase.ts` asks every module that keeps something.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import { ErrorNote, Icon, PageHeader, SkeletonRows, candidateIdOf, instant, signIn, useSession } from "@ai/core";
import {
  downloadMyData,
  useCurricula,
  useCurriculum,
  useGrantConsent,
  usePracticeConsent,
  useProfile,
  useSaveProfile,
  type ProfileDrive,
} from "@ai/m04";

import { readEmail } from "../lib/account";
import { useSignOut } from "../ui/useSignOut";
import { ERASE_REQUEST, eraseEverywhere, eraseParts, type EraseOutcome } from "../lib/erase";
import { confirmedDeletion, failureLines, worthRetrying } from "../lib/eraseOutcome";
import { SEMESTERS, defaultCourses, programmeLabel, semesterOf, yearForSemester } from "../lib/courses";
import { dailyReminderIcs, downloadIcs } from "../lib/goals";
import { GOAL_OPTIONS, writeGoal } from "../lib/practice";
import { CoursePicker } from "../ui/CoursePicker";
import { PhotoSettings } from "../ui/PhotoSettings";
import { AiKeySettings } from "../ui/AiKeySettings";
import { useAiKey } from "../lib/aiKey";
import { DrivePicker } from "../ui/DrivePicker";
import { RovixSettings } from "@ai/m21";

import { AccentPanel, ButtonStylePanel, PalettePanel } from "../ui/AccentPicker";

function Section({
  id,
  title,
  sub,
  children,
}: {
  id: string;
  title: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    // scroll-mt: opened at "#rovix", a section starts below the sticky top bar, not under it.
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-32 gap-4 border-b border-line py-8 last:border-0 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div>
        <h2 id={`${id}-h`} className="text-sm font-semibold text-ink">
          {title}
        </h2>
        {sub && <p className="mt-1 text-xs leading-relaxed text-ink-faint">{sub}</p>}
      </div>
      <div className="min-w-0 max-w-xl">{children}</div>
    </section>
  );
}

// `block`: without it a narrow input (the reminder, the DELETE box) sat on its
// label's line instead of under it, which no other field on the page did.
const field =
  "mt-1.5 block h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand";

/** The page's sections, for the index under the title (2026-12-10): ten
 *  sections over 4,300 px, with "Your data" last, had no way to jump. */
const STUDENT_SECTIONS: [string, string][] = [
  ["photo", "Picture"],
  ["profile", "Profile"],
  ["ai-key", "AI key"],
  ["courses", "Courses"],
  ["drives", "Drives"],
  ["rhythm", "Goal and reminder"],
  ["appearance", "Appearance"],
  ["rovix", "Rovix"],
  ["voice", "Voice"],
  ["privacy", "Your data"],
  ["account", "Account"],
];

function SectionIndex({ sections }: { sections: [string, string][] }) {
  // The section you are reading, lit in the index (round 3): on a 3,700 px page the index said where you
  // could go, not where you were. The last section whose top has passed under the bars wins.
  const [here, setHere] = useState(sections[0]?.[0] ?? "");
  useEffect(() => {
    const onScroll = () => {
      let current = sections[0]?.[0] ?? "";
      for (const [id] of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 150) current = id;
      }
      setHere(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [sections]);
  return (
    <nav
      aria-label="Settings sections"
      className="sticky top-14 z-10 -mx-4 mt-4 border-b border-line bg-canvas px-4 py-2 md:-mx-2 md:px-2"
    >
      {/* Wraps on a desktop: eleven tabs ran past the column and "Account" read "Acc…" with no
          scrollbar to say there was more (21 Dec live run, #116). A phone still scrolls the row. */}
      <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
        {sections.map(([id, label]) => (
          <li key={id} className="shrink-0">
            <a
              href={`#${id}`}
              aria-current={here === id ? "location" : undefined}
              className={`inline-flex h-8 items-center rounded-full px-3 text-sm transition-colors hover:bg-surface-sunken hover:text-ink ${
                here === id ? "bg-brand-soft font-medium text-ink" : "text-ink-soft"
              }`}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const OTHER = "other";
const GRADUATED = "graduated";

function Saved({ when }: { when: boolean }) {
  return when ? (
    <span className="inline-flex items-center gap-1 text-xs text-confirmed" role="status">
      <Icon name="check" size={13} /> Saved
    </span>
  ) : null;
}

export function Settings() {
  const session = useSession();
  const candidate = candidateIdOf(session);
  const navigate = useNavigate();
  const logout = useSignOut();
  const { hash } = useLocation();
  const profile = useProfile(candidate);
  const save = useSaveProfile(candidate);
  const consent = usePracticeConsent(candidate);
  const grant = useGrantConsent(candidate);
  const queries = useQueryClient();
  const [wiping, setWiping] = useState(false);
  const [wiped, setWiped] = useState<EraseOutcome[] | null>(null);
  const curricula = useCurricula();
  // `null` is an M04 without the route yet: no panel and no way in to one.
  const keysHere = useAiKey(candidate).data !== null;

  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [programme, setProgramme] = useState("");
  const [term, setTerm] = useState("");
  const [branch, setBranch] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [exporting, setExporting] = useState(false);
  // The saved programme drives the Courses section, not the unsaved select.
  const savedCurriculum = useCurriculum(profile.data?.curriculum_id || null);
  // The one being picked, so saving a new programme or semester can re-tick
  // that semester's courses in the same request.
  const pickedCurriculum = useCurriculum(programme && programme !== OTHER ? programme : null);

  useEffect(() => {
    if (!profile.data) return;
    setName(profile.data.display_name);
    setRole(profile.data.target_role);
    setProgramme(profile.data.curriculum_id || (profile.data.branch ? OTHER : ""));
    setTerm(
      profile.data.semester !== null
        ? String(profile.data.semester)
        : profile.data.year === "Graduated"
          ? GRADUATED
          : "",
    );
    setBranch(profile.data.branch);
  }, [profile.data]);

  // "/settings#rovix" (Rovix's panel), "#privacy" (his consent note): open at
  // that section, once the page below it has loaded.
  useEffect(() => {
    if (!hash || profile.isLoading) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash, profile.isLoading]);

  if (!candidate) {
    // Staff have no student record, but they have a look and a Rovix: both
    // were reachable only from the top bar, and Rovix's off switch has to
    // have somewhere to be turned back on (2026-11-03).
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Settings" subtitle="Signed in as staff — there is no student record to manage here, only how the platform looks for you." />
        <Section id="appearance" title="Appearance" sub="Pick a theme, and the colour of buttons and highlights.">
          <div className="space-y-6">
            <PalettePanel />
            <ButtonStylePanel />
            <AccentPanel />
          </div>
        </Section>
        <Section id="rovix" title="Rovix" sub="The guide in the corner: on or off, how see-through, the tour, and what he tells you about.">
          <RovixSettings />
        </Section>
        <Section id="account" title="Account">
          <button
            type="button"
            disabled={logout.busy}
            onClick={logout.leave}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm text-ink hover:border-line-strong"
          >
            <Icon name="arrowLeft" size={15} /> Sign out
          </button>
          {logout.error && <p role="alert">{logout.error}</p>}
        </Section>
      </div>
    );
  }

  const persist = (key: string, update: Parameters<typeof save.mutate>[0]) =>
    save.mutate(update, { onSuccess: () => setSavedAt(key) });

  const p = profile.data;
  const email = readEmail();

  /** The profile form's save. A new programme or semester re-ticks that
   *  semester's courses; the old ones belonged to another timetable. */
  const saveProfile = () => {
    const known = curricula.data?.find((c) => c.id === programme);
    const semester = /^[1-8]$/.test(term) ? Number(term) : null;
    const moved = (known?.id ?? "") !== (p?.curriculum_id ?? "") || semester !== (p?.semester ?? null);
    const fresh = moved && known && semester !== null ? defaultCourses(semesterOf(pickedCurriculum.data, semester)) : null;
    persist("profile", {
      display_name: name.trim(),
      target_role: role.trim(),
      year: term === GRADUATED ? "Graduated" : yearForSemester(semester),
      branch: known ? known.short : programme === OTHER ? branch.trim() : "",
      curriculum_id: known?.id ?? "",
      semester,
      ...(fresh ? { courses: fresh } : moved ? { courses: [] } : {}),
    });
    if (session && name.trim()) signIn({ ...session, name: name.trim() });
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Settings" subtitle="Your profile, your goals, and your data." />
      <SectionIndex sections={keysHere ? STUDENT_SECTIONS : STUDENT_SECTIONS.filter(([id]) => id !== "ai-key")} />

      {profile.isLoading ? (
        <SkeletonRows label="Loading your settings" rows={4} className="mt-8" />
      ) : profile.isError && !profile.data ? (
        /*
          The sections below each read the profile themselves (PhotoSettings, DrivePicker, ...). With
          the profile service down they used to mount, restart the failed query, flip it back to
          loading, and unmount again: a skeleton forever and about four requests a second, with no
          message. While the profile has failed, none of them mount.
        */
        <div className="mt-8">
          <ErrorNote
            message="Your settings could not be loaded."
            detail="The profile service did not answer. Nothing was changed."
            onRetry={() => void profile.refetch()}
          />
        </div>
      ) : (
        <>
          <Section
            id="photo"
            title="Your picture"
            sub="Shown at the top right of every page, on your tile in mock interviews when your camera is off, and on resumes you tailor. Without one, your initials show."
          >
            <PhotoSettings
              candidate={candidate}
              initials={(name || session?.name || "You")
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]!.toUpperCase())
                .join("")}
            />
          </Section>

          <Section id="profile" title="Profile" sub="Used for your greeting and to set what the interviewer asks.">
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                saveProfile();
              }}
            >
              <label className="block text-xs font-medium text-ink-soft">
                Name
                <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </label>
              <label className="block text-xs font-medium text-ink-soft">
                Role you're aiming for
                <input className={field} value={role} onChange={(e) => setRole(e.target.value)} placeholder="Software engineer" />
              </label>
              <label className="block text-xs font-medium text-ink-soft">
                Programme
                <select className={field} value={programme} onChange={(e) => setProgramme(e.target.value)}>
                  <option value="">—</option>
                  {(curricula.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {programmeLabel(c)}
                    </option>
                  ))}
                  <option value={OTHER}>Another branch</option>
                </select>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-ink-soft">
                  Current semester
                  <select className={field} value={term} onChange={(e) => setTerm(e.target.value)}>
                    <option value="">—</option>
                    {SEMESTERS.map((n) => (
                      <option key={n} value={String(n)}>
                        Semester {n}
                      </option>
                    ))}
                    <option value={GRADUATED}>Graduated</option>
                  </select>
                </label>
                {programme === OTHER && (
                  <label className="block text-xs font-medium text-ink-soft">
                    Branch
                    <input className={field} value={branch} onChange={(e) => setBranch(e.target.value)} />
                  </label>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button type="submit" disabled={save.isPending} className="h-9 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
                  Save
                </button>
                <Saved when={savedAt === "profile"} />
              </div>
              {email && <p className="text-xs text-ink-faint">Signed in with {email}.</p>}
            </form>
          </Section>

          {keysHere && (
            <Section
              id="ai-key"
              title="Your AI key"
              sub="Your interviews, marks and vivas can run on your own free Groq key."
            >
              <AiKeySettings candidate={candidate} />
            </Section>
          )}

          <Section
            id="courses"
            title="Courses"
            sub="This semester's, from your programme's curriculum. Each one that teaches something an interview asks gets a practice on Today."
          >
            {!p?.curriculum_id || p.semester === null ? (
              <p className="rounded-xl border border-line p-4 text-sm text-ink-soft">
                Pick your programme and current semester under Profile, and save — this semester's courses
                appear here.
              </p>
            ) : savedCurriculum.data ? (
              <CoursePicker
                idPrefix="settings-course"
                curriculum={savedCurriculum.data}
                semester={p.semester}
                selected={p.courses}
                onChange={(courses) => persist("courses", { courses })}
              />
            ) : (
              <SkeletonRows label="Loading your courses" rows={4} />
            )}
            <div className="mt-2">
              <Saved when={savedAt === "courses"} />
            </div>
          </Section>

          <Section id="drives" title="Drives" sub="Today counts down to the next one, and the interview setup offers each.">
            <DrivePicker
              drives={p?.drives ?? []}
              onChange={(drives: ProfileDrive[]) => persist("drives", { drives })}
            />
            <div className="mt-2">
              <Saved when={savedAt === "drives"} />
            </div>
          </Section>

          <Section id="rhythm" title="Goal and reminder" sub="A reminder your own calendar keeps — it works with the tab closed.">
            <p className="text-xs font-medium text-ink-soft">Interviews a week</p>
            <div className="mt-1.5 flex gap-1.5">
              {GOAL_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={(p?.weekly_goal ?? 3) === option}
                  onClick={() => {
                    writeGoal(option);
                    persist("goal", { weekly_goal: option });
                  }}
                  className={`h-9 min-w-10 rounded-lg px-3 text-sm font-medium ${
                    (p?.weekly_goal ?? 3) === option ? "bg-brand text-white" : "border border-line text-ink-soft hover:border-line-strong"
                  }`}
                >
                  {option}
                </button>
              ))}
              <span className="ml-2 self-center">
                <Saved when={savedAt === "goal"} />
              </span>
            </div>
            <label className="mt-5 block text-xs font-medium text-ink-soft">
              Daily reminder at
              <input
                type="time"
                className={`${field} max-w-[10rem]`}
                defaultValue={p?.reminder_time ?? ""}
                onBlur={(e) => persist("reminder", { reminder_time: e.target.value })}
              />
            </label>
            <div className="mt-3 flex items-center gap-3">
              {p?.reminder_time && (
                <button
                  type="button"
                  onClick={() => downloadIcs("practice-reminder.ics", dailyReminderIcs(p.reminder_time, window.location.origin))}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-brand"
                >
                  <Icon name="calendar" size={15} /> Add the {p.reminder_time} reminder to my calendar
                </button>
              )}
              <Saved when={savedAt === "reminder"} />
            </div>
          </Section>

          <Section id="appearance" title="Appearance" sub="Pick a theme, and the colour of buttons and highlights.">
            <div className="space-y-6">
              <PalettePanel />
              <ButtonStylePanel />
              <AccentPanel />
            </div>
          </Section>

          <Section id="rovix" title="Rovix" sub="The guide in the corner: on or off, how see-through, the tour, and what he tells you about.">
            <RovixSettings />
          </Section>

          <Section id="voice" title="Voice" sub="The interviewer reads each question aloud; every line is on screen too.">
            <div className="panel flex flex-wrap items-center gap-3 p-4">
              <Icon name="mic" size={17} className="shrink-0 text-brand" />
              <span className="min-w-0 flex-1 text-sm text-ink-soft">
                Hear each interviewer in the voice this browser gives them, and turn the voice on or off.
              </span>
              <button
                type="button"
                onClick={() => navigate("/voice")}
                className="h-9 rounded-lg border border-line px-3.5 text-sm font-medium text-ink hover:border-brand-line"
              >
                Hear your interviewers
              </button>
            </div>
          </Section>

          <Section id="privacy" title="Your data" sub="What is kept, and your rights over it.">
            <div className="panel p-4">
              {consent.isLoading ? (
                <SkeletonRows label="Checking consent" rows={1} />
              ) : consent.data ? (
                <p className="flex items-start gap-2.5 text-sm text-ink-soft">
                  <Icon name="checkCircle" size={17} className="mt-0.5 shrink-0 text-confirmed" />
                  <span>
                    <span className="font-medium text-ink">Your progress is being remembered.</span> You
                    agreed on{" "}
                    {instant(consent.data.granted_at).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                    . Your answers and
                    marks build your skill graph; placement staff see counts, never your answers.
                  </span>
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="flex flex-1 items-start gap-2.5 text-sm text-ink-soft">
                    <Icon name="info" size={17} className="mt-0.5 shrink-0 text-ink-faint" />
                    <span>
                      <span className="font-medium text-ink">Nothing is being remembered.</span> Your
                      interviews give notes, but your skill graph won't fill in.
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => grant.mutate()}
                    disabled={grant.isPending}
                    className="h-9 rounded-lg bg-brand px-3.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
                  >
                    Remember my progress
                  </button>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={exporting}
                onClick={async () => {
                  setExporting(true);
                  try {
                    await downloadMyData(candidate);
                  } finally {
                    setExporting(false);
                  }
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm font-medium text-ink hover:border-line-strong"
              >
                <Icon name="document" size={15} />
                {exporting ? "Preparing…" : "Download my data"}
              </button>
              <span className="text-xs text-ink-faint">
                Your skill graph and the evidence behind it, as a file. Each interview's notes are on its own page.
              </span>
            </div>

            <div className="mt-6 rounded-xl border border-contested-line bg-contested-soft p-4">
              <p className="text-sm font-semibold text-contested">Request deletion of your data</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                We'll ask to delete the following data. Some services may be unavailable.
                You'll see which ones confirm deletion. Deletion can't be undone.
              </p>
              <ul className="mt-2 list-disc pl-5 text-sm text-ink-soft">
                {ERASE_REQUEST.map((part) => <li key={part.module}>{part.label}</li>)}
              </ul>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                Your consent record stays, marked withdrawn, as the record of when you left,
                and material you shared with everyone stays for other students, without your name.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-ink-soft">
                Not included yet: aptitude tests, communication-coach drills, group
                discussions, a linked GitHub profile, integrity checks and company reports you wrote.
                To have those removed, write to us from Help.
              </p>
              <label className="mt-3 block text-xs font-medium text-ink-soft">
                Type DELETE to confirm
                <input className={`${field} max-w-[12rem]`} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
              <button
                type="button"
                disabled={confirm !== "DELETE" || wiping || !candidate}
                onClick={async () => {
                  if (!candidate) return;
                  setWiping(true);
                  try {
                    const outcomes = await eraseEverywhere(candidate);
                    setWiped(outcomes);
                    if (outcomes.every((o) => o.ok)) setConfirm("");
                    await queries.invalidateQueries();
                  } finally {
                    setWiping(false);
                  }
                }}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-contested px-3.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                <Icon name="trash" size={15} />
                {wiping ? "Deleting…" : "Request deletion of the listed data"}
              </button>
              {wiped && (
                <p className="mt-2 text-sm text-ink" role="status">
                  {confirmedDeletion(wiped.map((o) => ({ label: o.part.label, state: o.state })))}
                </p>
              )}
              {wiped && !wiped.every((o) => o.ok) && (
                <div className="mt-2 text-sm text-ink" role="alert">
                  <p>Deletion is still unconfirmed for the following items.</p>
                  <ul className="mt-1 list-disc pl-5">
                    {failureLines(wiped.map((o) => ({ label: o.part.label, state: o.state }))).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <p className="mt-1 text-ink-soft">
                    What is already gone stays gone.
                    {wiped.some((o) => o.state === "unsupported" || o.state === "refused") &&
                      " For the ones that are not ready or refused, contact us through Help."}
                  </p>
                  {wiped.some((o) => worthRetrying(o.state)) && (
                    <button
                      type="button"
                      disabled={wiping || !candidate}
                      onClick={async () => {
                        if (!candidate) return;
                        const again = wiped.filter((o) => worthRetrying(o.state)).map((o) => o.part);
                        setWiping(true);
                        try {
                          const retried = await eraseParts(candidate, again);
                          const merged = wiped.map((o) => retried.find((r) => r.part === o.part) ?? o);
                          setWiped(merged);
                          if (merged.every((o) => o.ok)) setConfirm("");
                          await queries.invalidateQueries();
                        } finally {
                          setWiping(false);
                        }
                      }}
                      className="mt-2 inline-flex h-8 items-center rounded-lg border border-line-strong px-3 text-sm font-medium text-ink disabled:opacity-40"
                    >
                      {wiping ? "Trying…" : `Try the ${wiped.filter((o) => worthRetrying(o.state)).length} that could not be reached again`}
                    </button>
                  )}
                </div>
              )}
            </div>
          </Section>

          <Section id="account" title="Account">
            <button
              type="button"
              disabled={logout.busy}
              onClick={logout.leave}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm text-ink hover:border-line-strong"
            >
              <Icon name="arrowLeft" size={15} /> Sign out
            </button>
            {logout.error && <p role="alert">{logout.error}</p>}
          </Section>
        </>
      )}
    </div>
  );
}
