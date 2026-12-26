/**
 * The first five minutes, as five milestones (2026-12-22).
 *
 * ── The founders' path ──────────────────────────────────────────────────────
 * The welcome walks the story the website's home page tells: academically qualified, come across
 * WePrepare, tell us where you are, have us handle your prep, your first offer letter. A candidate
 * pass (`ui/CandidatePass.tsx`) builds itself beside the questions: each answer is written onto it and a
 * hole is punched for each milestone done, so they can see what they are giving us and what it adds up to.
 *
 *   1  Academically qualified   their resume: we read their name, CGPA and links, and they confirm them
 *                                with their programme and semester.
 *   2  Come across WePrepare     "You're in the right place": the gap between academically qualified and
 *                                industry ready is what we close. And the role they're aiming for.
 *   3  Tell us where you are     LeetCode, Codeforces, CodeChef, HackerRank (M03 reads them and asks about
 *                                the problems behind the numbers) and a GitHub repo (M03 analyses it); this
 *                                semester's courses; and their grades in the courses already sat. A grade
 *                                starts that subject's questions in M06: an A+ starts them hard, and the
 *                                answers take it from there.
 *   4  Have us handle your prep  drives, the pace they'll keep (discipline is the point), and consent.
 *   5  Your first offer letter   the finish: help with referrals for the students who prepare hardest
 *                                (the team's decision of 2026-12-22; an offer letter is never promised),
 *                                and the first interview.
 *
 * ── What stays from before ──────────────────────────────────────────────────
 * Consent is asked last, where it applies, never first (2026-10-04, round 2). The programme and semester
 * come from M04's `/v1/curricula`, the college's own curriculum, and this semester's courses are ticked by
 * default (2026-10-13). Each step is saved as it is left, so a refresh resumes (2026-11-22).
 *
 * ── Nothing is skipped (2026-12-22) ─────────────────────────────────────────
 * The founders: "dont let them skip ... through this we aim to build trust". Every answer shows on the
 * pass, so "Next" waits until a step is answered and says what is still needed (`lib/milestones.ts`,
 * `stillNeeded`): the resume and CGPA, the coding profiles, this semester's courses, the grades and the
 * pace. The role is the one step they left skippable. Two answers stay answers: "No drives yet", and
 * declining consent, which has to be free to refuse. A resume M01 cannot read (or M01 down) is not a dead end: the fields are then filled by hand. The role becomes the first goal in M22. And it ends IN the product: the first interview.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { Icon, SkeletonRows, api, candidateIdOf, signIn, useSession } from "@ai/core";
import { useCandidateResumes, useResumeContact, useUploadResume, type Resume } from "@ai/m01";
import { useLinkProfiles, useSubmitRepo } from "@ai/m03";
import {
  useCurricula,
  useCurriculum,
  useGrantConsent,
  usePracticeConsent,
  useProfile,
  useSaveProfile,
  type ProfileCompany,
  type ProfileDrive,
} from "@ai/m04";
import { useCreateSession } from "@ai/m06";
import { useCatalogue } from "@ai/m22";

import { firstName } from "../lib/account";
import {
  SEMESTERS,
  courseIndex,
  coursePracticeLine,
  defaultCourses,
  programmeLabel,
  semesterOf,
  yearForSemester,
} from "../lib/courses";
import { countdownLabel, dailyReminderIcs, daysUntil, downloadIcs, dueByLabel, nextDrive } from "../lib/goals";
import {
  CODING_SITES,
  SITE_NAME,
  academicsLine,
  neededLine,
  stillNeeded,
  addableCourses,
  aimLine,
  bestGrades,
  cgpaFrom,
  gradeScale,
  notGraded,
  handlesFromLinks,
  prepLine,
  satCourses,
  whereLine,
  type CodingSite,
} from "../lib/milestones";
import { GOAL_OPTIONS, writeGoal } from "../lib/practice";
import { NOT_CODING, aimValue, whereValue } from "../lib/candidatePass";
import { MILESTONES, MILESTONE_OF, welcomeSteps } from "../lib/welcomeSteps";
import { goTo, stepBack, viewOf } from "../lib/welcomeHistory";
import { CoursePicker } from "../ui/CoursePicker";
import { DrivePicker, type PendingDrive } from "../ui/DrivePicker";
import { CandidatePass } from "../ui/CandidatePass";
import { WelcomeFinish, type OwnWords, type SheetSection } from "../ui/WelcomeFinish";

function Step({
  milestone,
  cheer,
  onBack,
  children,
}: {
  milestone: number;
  cheer: string;
  /** The step before, with every answer kept (24 Dec audit, A84: no step had a way back). */
  onBack?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="wl-panel">
      <span className="wl-ghost" aria-hidden="true">
        {milestone + 1}
      </span>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex h-9 items-center gap-1.5 rounded-lg pr-2 text-sm text-ink-soft hover:text-ink"
        >
          <Icon name="arrowRight" size={15} className="rotate-180" /> Back
        </button>
      )}
      <p className="wl-chip">
        Milestone {milestone + 1} of {MILESTONES.length} · {MILESTONES[milestone]}
      </p>
      <div className="page-in relative mt-6">{children}</div>
      {cheer && <p className="wl-cheer">{cheer}</p>}
    </div>
  );
}

function Next({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="bg-brand-gradient inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-glow disabled:opacity-50"
    >
      {children}
      <Icon name="arrowRight" size={16} />
    </button>
  );
}

function Skip({ onClick, children = "Skip for now" }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="h-11 rounded-xl px-4 text-sm text-ink-soft hover:text-ink">
      {children}
    </button>
  );
}

const field =
  "mt-1.5 block h-11 w-full rounded-lg border border-line bg-surface px-3 text-[0.9375rem] text-ink outline-none focus:border-brand";

/** The gentlest real start, and what Today's "Start my first interview" opens too. Ten minutes, not 15
 *  (24 Dec audit, A43): session one should be easy to finish; the planner still keeps one full question. */
const FIRST_INTERVIEW = { minutes: 10, mode: "practice" } as const;
/** How long the last step waits for M22 to set the first goal before moving on without it. */
const GOAL_WAIT_MS = 12_000;
/** M01 is still reading the file: ask again shortly. */
const READING = new Set(["queued", "parsing"]);
/** What M04 accepts as a CGPA (router.ProfileIn). */
const CGPA = /^\d{1,3}(\.\d{1,2})?%?$/;

/** A programme the college has published no curriculum for (yet). */
const OTHER = "other";
const GRADUATED = "graduated";

export function Welcome() {
  const session = useSession();
  const candidate = candidateIdOf(session);
  const navigate = useNavigate();
  const profile = useProfile(candidate);
  const grant = useGrantConsent(candidate);
  const consent = usePracticeConsent(candidate);
  const save = useSaveProfile(candidate);
  const create = useCreateSession();
  const curricula = useCurricula();
  const resumes = useCandidateResumes(candidate ?? undefined);
  const upload = useUploadResume();
  const linkProfiles = useLinkProfiles();
  const submitRepo = useSubmitRepo();

  // The step and the finish sheet are kept in the history entry, so the browser's Back goes one step back.
  const location = useLocation();
  const { step, done } = viewOf(location.state);
  const [settingGoal, setSettingGoal] = useState(false);
  const [firstGoal, setFirstGoal] = useState<{ id: string; by: string | null } | null>(null);
  const [declined, setDeclined] = useState(false);
  const [name, setName] = useState(session?.name && session.name !== "New student" ? session.name : "");
  const [cgpa, setCgpa] = useState("");
  const [role, setRole] = useState("");
  // A curriculum id, OTHER, or "" for not said.
  const [programme, setProgramme] = useState("");
  // "1".."8", GRADUATED, or "" for not said.
  const [term, setTerm] = useState("");
  const [branch, setBranch] = useState("");
  const [courses, setCourses] = useState<string[]>([]);
  // The programme and semester the ticks were defaulted for, so going back and
  // changing either re-ticks the new semester instead of keeping the old one's.
  const [coursesFor, setCoursesFor] = useState("");
  const [grades, setGrades] = useState<Record<string, string>>({});
  // Courses the student added to grade beyond the ones they have sat (an elective), in the order added.
  const [added, setAdded] = useState<string[]>([]);
  const [handles, setHandles] = useState<Partial<Record<CodingSite, string>>>({});
  const [repo, setRepo] = useState("");
  // "Just getting started": no coding profile yet. An answer, kept on the profile (2026-12-22).
  const [justStarting, setJustStarting] = useState(false);
  // "My work isn't code": the answer for an aim with no coding in it (a sales student was held here, 2026-12-26).
  const [notCoding, setNotCoding] = useState(false);
  const clearNoProfile = () => {
    setJustStarting(false);
    setNotCoding(false);
  };
  // The roles a goal can be set for, as M22 lists them. The box takes any other role as well.
  const roles = useCatalogue();
  // Which of the fields above were read off the resume, to say so beside them.
  const [fromResume, setFromResume] = useState<Set<string>>(new Set());
  const [companies, setCompanies] = useState<ProfileCompany[]>([]);
  const [drives, setDrives] = useState<ProfileDrive[]>([]);
  const [goal, setGoal] = useState(3);
  const [reminder, setReminder] = useState("");
  // The pace is chosen, not defaulted: the 3 a fresh profile holds is nobody's answer.
  const [paceChosen, setPaceChosen] = useState(false);
  const [resumeId, setResumeId] = useState<string | undefined>();
  // A drive typed into the picker but not added: the step's button adds it rather than dropping it (A15).
  const [pendingDrive, setPendingDrive] = useState<PendingDrive | null>(null);
  const addDriveRef = useRef<(() => ProfileDrive[] | null) | null>(null);
  // The last page: three answers in the student's own words, and where Go leads once the stamp has played.
  const [words, setWords] = useState<OwnWords>({ self: "", weprepare: "", help: "" });
  // What was last sent to M03, so going back and forward doesn't send it twice.
  const sentHandles = useRef("");
  const sentRepo = useRef("");

  const curriculumId = programme && programme !== OTHER ? programme : null;
  const curriculum = useCurriculum(curriculumId);
  const semester = /^[1-8]$/.test(term) ? Number(term) : null;
  const graduated = term === GRADUATED;
  const pickKey = `${programme}:${term}`;
  useEffect(() => {
    if (!curriculum.data || semester === null || coursesFor === pickKey) return;
    setCourses(defaultCourses(semesterOf(curriculum.data, semester)));
    setCoursesFor(pickKey);
  }, [curriculum.data, semester, pickKey, coursesFor]);

  // Answers already on the profile (given in Settings, or in a welcome left
  // half-way) are where this starts, not blanks: finishing would otherwise
  // save "—" over a semester the student had already told us (2026-10-13).
  const seeded = useRef(false);
  useEffect(() => {
    const saved = profile.data;
    if (!saved || seeded.current) return;
    seeded.current = true;
    if (saved.display_name) setName(saved.display_name);
    if (saved.cgpa) setCgpa(saved.cgpa);
    if (saved.target_role) setRole(saved.target_role);
    if (saved.curriculum_id) setProgramme(saved.curriculum_id);
    else if (saved.branch) {
      setProgramme(OTHER);
      setBranch(saved.branch);
    }
    if (saved.semester !== null) setTerm(String(saved.semester));
    else if (saved.year === "Graduated") setTerm(GRADUATED);
    if (saved.curriculum_id && saved.semester !== null) {
      setCourses(saved.courses);
      setCoursesFor(`${saved.curriculum_id}:${saved.semester}`);
    }
    if (saved.course_grades && Object.keys(saved.course_grades).length) setGrades(saved.course_grades);
    if (saved.just_getting_started) setJustStarting(true);
    if (saved.companies.length) setCompanies(saved.companies);
    if (saved.drives.length) setDrives(saved.drives);
    setGoal(saved.weekly_goal);
    if (saved.reminder_time) setReminder(saved.reminder_time);
    const own = saved.own_words ?? {};
    setWords({ self: own.self ?? "", weprepare: own.weprepare ?? "", help: own.help ?? "" });
  }, [profile.data]);

  // Each step opens at its top, its heading focused (24 Dec audit, A12): leaving a long step kept the scroll
  // position, so the grades step opened mid-list with its heading off screen.
  const firstShown = useRef(true);
  useEffect(() => {
    if (firstShown.current) {
      firstShown.current = false;
      return;
    }
    // Instant, not the page's smooth scroll: a smooth scroll from the bottom of a long step was cut short as the
    // next step rendered, and the step opened part-way down (24 Dec live walk; A66: navigation is instant).
    window.scrollTo({ top: 0, behavior: "instant" });
    const heading = document.querySelector<HTMLElement>(".wl-panel h1, .wf-a4 h1, h1");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }, [step, done]);

  /* ── the resume: read, then confirmed ─────────────────────────────────────── */

  // A resume added before (on Home, or a welcome left half-way) is read, not asked for again.
  useEffect(() => {
    if (resumeId || !resumes.data?.length) return;
    const newest = [...resumes.data].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]!;
    setResumeId(newest.id);
  }, [resumes.data, resumeId]);
  const read = useQuery({
    queryKey: ["welcome", "resume", resumeId],
    enabled: Boolean(resumeId),
    retry: false,
    queryFn: () => api.get<Resume>(`/v1/resumes/${resumeId}`),
    refetchInterval: (q) => (q.state.data && READING.has(q.state.data.parse_status) ? 1500 : false),
  });
  // M01 reads the file before it answers the upload (its language model runs then), so the upload IS the read.
  const reading =
    upload.isPending || (Boolean(resumeId) && (read.isLoading || Boolean(read.data && READING.has(read.data.parse_status))));
  const parsed = Boolean(read.data && !READING.has(read.data.parse_status) && read.data.parse_status !== "failed");
  // The links are in the contact block M01 keeps masked; the student asking for their own is on purpose.
  const contact = useResumeContact(resumeId, parsed);
  const filledFrom = useRef<string | null>(null);
  useEffect(() => {
    if (!parsed || !read.data || filledFrom.current === read.data.id) return;
    filledFrom.current = read.data.id;
    const entities = read.data.entities;
    const found: string[] = [];
    if (entities?.name && !name.trim()) {
      setName(entities.name);
      found.push("name");
    }
    const fromFile = cgpaFrom(entities?.education ?? [], read.data.redacted_text);
    if (fromFile && !cgpa.trim()) {
      setCgpa(fromFile);
      found.push("cgpa");
    }
    if (found.length) setFromResume((s) => new Set([...s, ...found]));
    // Once per resume, over whatever has been typed by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, read.data]);
  const linksFrom = useRef<string | null>(null);
  useEffect(() => {
    if (!contact.data || linksFrom.current === contact.data.resume_id) return;
    linksFrom.current = contact.data.resume_id;
    const found = handlesFromLinks(contact.data.links);
    const typed = Object.fromEntries(Object.entries(handles).filter(([, v]) => v?.trim()));
    setHandles({ ...found.handles, ...typed });
    const repoFound = Boolean(found.repo && !repo.trim());
    if (repoFound) setRepo(found.repo);
    setFromResume(
      (s) =>
        new Set([...s, ...Object.keys(found.handles).filter((k) => !typed[k]), ...(repoFound ? ["github"] : [])]),
    );
    // Once per resume, over whatever has been typed by then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact.data]);

  // Consent is asked once, never re-asked: a student who already gave it (the
  // demo student, a second visit) has no consent step. Latched when it first
  // loads, so granting it on the last step doesn't remove a step under the student.
  const hadConsent = useRef<boolean | null>(null);
  if (consent.isSuccess && hadConsent.current === null) hadConsent.current = Boolean(consent.data);

  if (!candidate) return <Navigate to="/" replace />;

  /* ── the steps ───────────────────────────────────────────────────────────── */

  const askConsent = hadConsent.current !== true;
  const sat = satCourses(curriculum.data, semester, graduated);
  const steps = welcomeSteps({
    hasProgramme: Boolean(curriculumId && (semester !== null || graduated)),
    hasSemester: semester !== null,
    hasSatCourses: sat.length > 0,
    askConsent,
  });
  const at = Math.min(step, steps.length - 1);
  const key = steps[at]!;

  const known = curricula.data?.find((c) => c.id === curriculumId);
  const index = courseIndex(curriculum.data);
  const scale = gradeScale(curriculum.data);
  const ungraded = notGraded(curriculum.data);
  const graded = bestGrades(grades, (code) => index.get(code)?.title, scale);
  const drive = nextDrive(drives);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    upload.mutate({ candidateId: candidate, file }, { onSuccess: (resume) => setResumeId(resume.id) });
  };

  /** Every answer given so far, as the profile holds it. */
  const answers = () => ({
    display_name: name.trim(),
    ...(CGPA.test(cgpa.trim()) || !cgpa.trim() ? { cgpa: cgpa.trim() } : {}),
    target_role: role.trim(),
    year: graduated ? "Graduated" : yearForSemester(semester),
    branch: known ? known.short : branch.trim(),
    curriculum_id: known ? known.id : "",
    ...(graduated ? { semester: null } : semester !== null ? { semester } : {}),
    courses: known && semester !== null ? courses : [],
    ...(known ? { course_grades: Object.fromEntries(Object.entries(grades).filter(([, g]) => g)) } : {}),
    just_getting_started: justStarting,
    companies,
    drives,
    weekly_goal: goal,
    reminder_time: reminder,
  });

  /**
   * Each step is saved as it is left (good_and_bads polish, 2026-11-22): a
   * refresh halfway used to lose every answer, because only the last step
   * saved. M04 keeps the fields it is not sent and never un-stamps a welcome,
   * so a draft is safe; coming back resumes from it (the seeding above).
   */
  const next = (overrides: Partial<ReturnType<typeof answers>> = {}) => {
    save.mutate({ ...answers(), ...overrides });
    goTo(navigate, location.state, { step: at + 1 });
  };
  /** One step back, answers kept and saved (A84). */
  const back = () => {
    save.mutate(answers());
    stepBack(navigate, location.state);
  };

  /** The handles go to M03, which reads the public profiles in the background; the repo starts its analysis. */
  const leaveProfiles = () => {
    const clean = Object.fromEntries(CODING_SITES.map((s) => [s, (handles[s] ?? "").trim()]).filter(([, v]) => v));
    const said = JSON.stringify(clean);
    if (Object.keys(clean).length && said !== sentHandles.current) {
      sentHandles.current = said;
      linkProfiles.mutate(clean);
    }
    const link = repo.trim();
    if (link && link !== sentRepo.current) {
      sentRepo.current = link;
      submitRepo.mutate(link);
    }
    next();
  };

  /** Save every answer, stamp the welcome as done, then show the last screen. */
  const saveAll = () =>
    save.mutate(
      { ...answers(), onboarded: true },
      {
        onSuccess: async () => {
          writeGoal(goal);
          // The account card and greeting read the session's name.
          if (session && name.trim()) signIn({ ...session, name: name.trim() });
          // Before the last screen, so the first interview (a mixed one) is
          // already drawn from the goal's tracks.
          setSettingGoal(true);
          await Promise.race([makeFirstGoal(), new Promise((r) => window.setTimeout(r, GOAL_WAIT_MS))]);
          setSettingGoal(false);
          goTo(navigate, location.state, { step: at, done: true });
        },
      },
    );

  /**
   * The role becomes the student's first goal (M22), with the nearest drive as
   * its deadline (good_and_bads #6, 2026-11-22). Only when there is no goal
   * yet; M22 refuses a role it cannot read, and M22 down is not an error here
   * — Your goals asks for it then.
   */
  const makeFirstGoal = async (): Promise<void> => {
    const text = role.trim();
    if (!text) return;
    try {
      const overview = await api.get<{ goals: unknown[] }>("/v1/goals");
      if (overview.goals.length > 0) return;
      const deadline = drive && daysUntil(drive.date) > 0 ? drive.date : undefined;
      const made = await api.post<{ goal_id: string }>("/v1/goals", deadline ? { text, deadline } : { text });
      setFirstGoal({ id: made.goal_id, by: deadline ? dueByLabel(drive!) : null });
    } catch {
      /* not read, or M22 not running: nothing is set, nothing is claimed */
    }
  };

  /** Go: the student has checked the sheet; their own words are saved. The stamp and the promise play next. */
  const go = () => {
    const own = Object.fromEntries(
      Object.entries(words)
        .map(([k, v]) => [k, v.trim()])
        .filter(([, v]) => v),
    ) as Partial<OwnWords>;
    save.mutate({ own_words: own });
  };

  /** Yes to the first interview: it is built, and its plan opens. Not built before the student says yes. */
  const startFirst = () =>
    create.mutate(
      { ...FIRST_INTERVIEW },
      {
        // Straight to the plan: the student sees what they'll be asked, then starts.
        onSuccess: (created) => navigate(`/mock/${created.id}/plan`, { replace: true }),
        // /mock reads only 15, 30 or 45 from the address, so the fallback asks for the nearest it understands.
        onError: () => navigate(`/mock?minutes=15&mode=${FIRST_INTERVIEW.mode}`, { replace: true }),
      },
    );

  const shown = firstName(name);
  const programmeName = known ? programmeLabel({ ...known, curriculum_year: null }) : programme === OTHER ? branch.trim() : "";
  const lines = [
    academicsLine({ cgpa: CGPA.test(cgpa.trim()) ? cgpa.trim() : "", programme: programmeName, semester, graduated }),
    aimValue(role),
    whereValue({ handles, repo, justStarting, notCoding }),
    // The pace only once it has been chosen (A13: the pass said "3 sessions a week" before anyone picked a pace).
    prepLine({
      goal,
      paceChosen: paceChosen || done,
      drive: drive?.label ?? null,
      touched: done || key === "rhythm" || key === "consent" || drives.length > 0,
    }),
  ];
  const satCodes = new Set(sat.map((s) => s.course.code));
  const extra = [...new Set([...added, ...Object.keys(grades).filter((c) => !satCodes.has(c))])].filter((c) => index.has(c));
  const resumeState =
    read.data && parsed
      ? "read"
      : reading
        ? "reading"
        : upload.isError || read.isError || read.data?.parse_status === "failed"
          ? "unreadable"
          : "none";
  const needed = stillNeeded(key, {
    resume: resumeState,
    name,
    cgpa,
    programme,
    branch,
    term,
    role,
    handles,
    repo,
    justStarting,
    notCoding,
    courses,
    coursesLoaded: Boolean(curriculum.data) && !curriculum.isError,
    gradable: curriculum.data ? [...satCodes, ...extra] : [],
    grades,
    paceChosen,
  });
  // Beside the button it waits on, so it is read where the student is looking (and never under the path).
  const stillLine = needed.length ? (
    <p className="min-w-[12rem] flex-1 pl-2 text-sm leading-snug text-ink-faint">{neededLine(needed)}</p>
  ) : null;
  // Only while the field still holds what the resume said: a cleared field is the student's own.
  const resumeNote = (what: string, value: string) =>
    fromResume.has(what) && value.trim() ? <span className="ml-1.5 text-2xs font-normal text-brand">from your resume</span> : null;

  /* ── 5 · your first offer letter: an A4 sheet of everything, a cross-check, Go, the stamp, the promise ── */
  if (done) {
    const degree = read.data?.entities?.education?.find((e) => e.degree)?.degree;
    const cgpaShown = CGPA.test(cgpa.trim()) ? cgpa.trim() : "";
    const termShown = graduated ? "Graduated" : semester !== null ? `Semester ${semester}` : "";
    const longDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const sites = CODING_SITES.filter((s) => handles[s]?.trim()).map((s) => `${SITE_NAME[s]}: ${handles[s]!.trim()}`);
    const courseNames = (known && semester !== null ? courses : []).map((code) => index.get(code)?.title ?? code);
    const sections: SheetSection[] = [
      {
        milestone: 0,
        title: MILESTONES[0],
        rows: [
          ["Resume", parsed ? `Read${degree ? `: ${degree}` : ""}` : resumeId ? "Added" : ""],
          ["Programme", programmeName],
          ["Semester", termShown],
          ["CGPA", cgpaShown],
        ],
      },
      {
        milestone: 1,
        title: MILESTONES[1],
        rows: [
          ["Aiming for", role.trim() || "Not chosen yet"],
          ["First goal", firstGoal ? `Set from that aim${firstGoal.by ? `, due by ${firstGoal.by}` : ""}` : ""],
        ],
      },
      {
        milestone: 2,
        title: MILESTONES[2],
        rows: [
          ["Coding profiles", sites.length ? sites.join(" · ") : whereValue({ handles: {}, repo: "", justStarting, notCoding })],
          ["GitHub repository", repo.trim()],
          ["This semester", courseNames.join(" · ")],
          ["Grades you gave", graded.map((g) => `${g.title} ${g.grade}`).join(" · ")],
        ],
      },
      {
        milestone: 3,
        title: MILESTONES[3],
        rows: [
          ["Drives", drives.map((d) => `${d.label}, ${longDate(d.date)}`).join(" · ") || "None yet"],
          ["Pace", `${goal} session${goal === 1 ? "" : "s"} a week`],
          ["Reminder", reminder ? `Every day at ${reminder}` : ""],
          ["Your progress", declined ? "Not saved (you can turn it on in Settings)" : "Saved"],
        ],
      },
    ];
    // Edit: back to the first step of that milestone; finishing it again brings the sheet back.
    const editMilestone = (m: number) => {
      const i = steps.findIndex((k) => MILESTONE_OF[k] === m);
      goTo(navigate, location.state, { step: Math.max(0, i) });
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    return (
      <>
        <div className="mx-auto w-full max-w-3xl pt-6 pb-16">
          <p className="mb-2 text-xs font-medium text-ink-faint">
            Milestone {MILESTONES.length} of {MILESTONES.length} · {MILESTONES[MILESTONES.length - 1]}
          </p>
          <p className="mb-5 text-[0.9375rem] text-ink-soft">
            Here is everything you told us, on one sheet. Check it, and change anything that isn't right.
          </p>
          <div className="page-in">
            <WelcomeFinish
              name={name.trim()}
              subtitle={[programmeName, termShown, cgpaShown && `CGPA ${cgpaShown}`].filter(Boolean).join(" · ")}
              sections={sections}
              words={words}
              onWords={setWords}
              onEdit={editMilestone}
              onGo={go}
              onStart={startFirst}
              starting={create.isPending}
              onHome={() => navigate("/", { replace: true })}
            />
          </div>
        </div>
      </>
    );
  }

  let body: ReactNode;

  if (key === "resume") {
    /* ── 1 · academically qualified: the resume, and where they are in their degree ── */
    const degree = read.data?.entities?.education?.find((e) => e.degree)?.degree;
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">Welcome{shown ? `, ${shown}` : ""}. Start with your resume.</h1>
        <p className="mt-2 text-ink-soft">
          It says what college has already given you: your degree, your CGPA, what you've built. We read it, and you
          check what we read.
        </p>
        <div className="panel mt-6 p-5">
          {reading ? (
            <div>
              <p className="text-sm font-medium text-ink">Reading your resume…</p>
              <p className="mt-0.5 text-sm text-ink-soft">It takes a few seconds. You can carry on below while we read.</p>
            </div>
          ) : read.data && parsed ? (
            <div className="flex items-start gap-3">
              <Icon name="checkCircle" size={18} className="mt-0.5 shrink-0 text-brand" />
              <div className="min-w-0 text-sm">
                <p className="font-medium text-ink">Read.{degree ? ` ${degree}.` : ""}</p>
                <p className="mt-0.5 text-ink-soft">Check what we filled in below, and change anything that's wrong.</p>
              </div>
            </div>
          ) : read.data?.parse_status === "failed" ? (
            <p role="alert" className="text-sm text-contested">
              We couldn't read that file. Try a PDF, or fill in the fields below yourself.
            </p>
          ) : (
            <p className="text-sm text-ink-soft">
              A PDF or Word file. We'll read your name, your CGPA and your profile links from it.
            </p>
          )}
          <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink hover:border-line-strong">
            <Icon name="document" size={16} />
            {upload.isPending ? "Uploading…" : resumeId ? "Use a different file" : "Choose your resume"}
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              disabled={upload.isPending}
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          {upload.isError && (
            <p role="alert" className="mt-3 text-sm text-contested">
              That didn't upload: {(upload.error as Error).message}
            </p>
          )}
        </div>
        <div className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
            <label className="block text-sm font-medium text-ink">
              Your name{resumeNote("name", name)}
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </label>
            <label className="block text-sm font-medium text-ink">
              CGPA{resumeNote("cgpa", cgpa)}
              <input
                className={field}
                value={cgpa}
                onChange={(e) => setCgpa(e.target.value)}
                inputMode="decimal"
                placeholder="e.g. 8.4"
                aria-invalid={cgpa.trim() !== "" && !CGPA.test(cgpa.trim())}
              />
            </label>
          </div>
          {cgpa.trim() !== "" && !CGPA.test(cgpa.trim()) && (
            <p className="text-xs text-contested">A number like 8.42, or a percentage like 84%.</p>
          )}
          <label className="block text-sm font-medium text-ink">
            Your programme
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
            <label className="block text-sm font-medium text-ink">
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
              <label className="block text-sm font-medium text-ink">
                Branch
                <input className={field} value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="e.g. ECE" />
              </label>
            )}
          </div>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <Next onClick={() => next()} disabled={needed.length > 0}>
            Next
          </Next>
          {stillLine}
        </div>
      </>
    );
  } else if (key === "aim") {
    /* ── 2 · come across WePrepare: the right place ──────────────────────── */
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">You're in the right place{shown ? `, ${shown}` : ""}.</h1>
        <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">
          {CGPA.test(cgpa.trim()) ? `A CGPA of ${cgpa.trim()} says` : "Your degree says"} you're academically qualified.
          Placements ask something else: whether you're industry ready. That gap is what WePrepare closes, one interview
          at a time, with a panel that follows up on what you actually say.
        </p>
        <label className="mt-6 block text-sm font-medium text-ink">
          What are you preparing for?
          <input
            className={field}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g. Software engineer, Data analyst, Business development"
            list="roles"
          />
          <datalist id="roles">
            {(roles.data?.roles ?? []).map((r) => (
              <option key={r.id} value={r.name} />
            ))}
          </datalist>
        </label>
        <p className="mt-2 text-xs text-ink-faint">It becomes your first goal, and we plan the way to it.</p>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <Next onClick={() => next()}>Next</Next>
          {/* The one step the founders left skippable (2026-12-22): a role can be set on Your goals later. */}
          <Skip onClick={() => next()} />
        </div>
      </>
    );
  } else if (key === "profiles") {
    /* ── 3 · tell us where you are: coding profiles and a repo ───────────── */
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">Tell us where you are.</h1>
        <p className="mt-2 text-ink-soft">
          Your coding profiles say where you stand today. We read the public numbers, and the panel asks about the
          problems behind them.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {CODING_SITES.map((site) => (
            <label key={site} className="block text-sm font-medium text-ink">
              {SITE_NAME[site]} username{resumeNote(site, handles[site] ?? "")}
              <input
                className={field}
                value={handles[site] ?? ""}
                onChange={(e) => {
                  setHandles((h) => ({ ...h, [site]: e.target.value }));
                  if (e.target.value.trim()) clearNoProfile();
                }}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          ))}
        </div>
        <label className="mt-4 block text-sm font-medium text-ink">
          A GitHub repo you'd like to be asked about{resumeNote("github", repo)}
          <input
            className={field}
            value={repo}
            onChange={(e) => {
              setRepo(e.target.value);
              if (e.target.value.trim()) clearNoProfile();
            }}
            placeholder="https://github.com/you/project"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <p className="mt-2 text-xs text-ink-faint">Public profiles only. You can change these, or add more, on GitHub projects later.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          {(
            [
              ["Just getting started", justStarting, setJustStarting, setNotCoding],
              [NOT_CODING, notCoding, setNotCoding, setJustStarting],
            ] as const
          ).map(([label, on, set, clearOther]) => (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              disabled={CODING_SITES.some((site) => handles[site]?.trim()) || Boolean(repo.trim())}
              onClick={() => {
                set(!on);
                clearOther(false);
              }}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium disabled:opacity-40 ${
                on ? "border-brand bg-brand-soft text-ink" : "border-line bg-surface text-ink-soft hover:border-line-strong"
              }`}
            >
              {on && <Icon name="check" size={15} className="text-brand" />}
              {label}
            </button>
          ))}
          <span className="basis-full text-sm text-ink-faint">
            No profile yet, or an aim without code in it, like sales or HR? Either is a fine place to start.
          </span>
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <Next onClick={leaveProfiles} disabled={needed.length > 0}>
            Next
          </Next>
          {stillLine}
        </div>
      </>
    );
  } else if (key === "courses" && semester !== null) {
    /* ── 3 · tell us where you are: this semester's courses ──────────────── */
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">Which courses are you taking this semester?</h1>
        <p className="mt-2 text-ink-soft">
          Semester {semester}
          {known ? ` of ${programmeLabel({ ...known, curriculum_year: null })}` : ""}. Each course you tick gets its own
          practice on Today, and a mixed interview asks about what your courses have covered.
        </p>
        <div className="mt-6">
          {curriculum.data ? (
            <CoursePicker curriculum={curriculum.data} semester={semester} selected={courses} onChange={setCourses} />
          ) : curriculum.isError ? (
            <p role="alert" className="text-sm text-contested">
              The course list didn't load: {(curriculum.error as Error).message}
            </p>
          ) : (
            <SkeletonRows label="Loading your semester's courses" rows={5} />
          )}
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <Next onClick={() => next()} disabled={needed.length > 0}>
            Next
          </Next>
          {stillLine}
        </div>
      </>
    );
  } else if (key === "grades") {
    /* ── 3 · tell us where you are: grades in the courses already sat ────── */
    const addable = addableCourses(curriculum.data, new Set([...satCodes, ...extra]));
    const bySemester = new Map<number, typeof sat>();
    for (const row of sat) bySemester.set(row.semester, [...(bySemester.get(row.semester) ?? []), row]);
    const takeBack = (code: string) => {
      setAdded((a) => a.filter((c) => c !== code));
      setGrades((g) => Object.fromEntries(Object.entries(g).filter(([c]) => c !== code)));
    };
    const gradeRow = (code: string, title: string, mine = false) => (
      <li key={code} className="flex items-center justify-between gap-4 border-b border-line py-2.5">
        <span className="min-w-0 text-sm text-ink">
          {title} <span className="text-2xs text-ink-faint">{code}</span>
          {mine && (
            <button
              type="button"
              onClick={() => takeBack(code)}
              className="ml-2 text-2xs text-ink-faint underline-offset-2 hover:text-ink hover:underline"
              aria-label={`Remove ${title}`}
            >
              Remove
            </button>
          )}
        </span>
        <select
          aria-label={`Your grade in ${title}`}
          className={`h-9 ${ungraded ? "w-auto max-w-[16rem]" : "w-24"} shrink-0 rounded-lg border border-line bg-surface px-2 text-sm text-ink outline-none focus:border-brand`}
          value={grades[code] ?? ""}
          onChange={(e) => setGrades((g) => ({ ...g, [code]: e.target.value }))}
        >
          <option value="">—</option>
          {scale.map(([letter]) => (
            <option key={letter} value={letter}>
              {letter}
            </option>
          ))}
          {/* A14 (the owner's call): an answer, not a skip; it never starts a topic harder or easier. */}
          {ungraded && <option value={ungraded}>Not graded yet / don't remember</option>}
        </select>
      </li>
    );
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">How did your courses go?</h1>
        <p className="mt-2 text-ink-soft">
          Give each grade as it is, good or bad. A low mark is never held against you: your answers decide where each
          subject goes. Where a grade is high, that subject's questions start harder.
          {ungraded && " No grade yet, or you don't remember it? Choose “Not graded yet”: that subject starts where it would anyway."}
        </p>
        {curriculum.data ? (
          <div className="mt-6 space-y-6">
            {[...bySemester.entries()].map(([number, rows]) => (
              <section key={number}>
                <h2 className="text-xs font-medium text-ink-faint">Semester {number}</h2>
                <ul className="mt-1 border-t border-line">{rows.map(({ course }) => gradeRow(course.code, course.title))}</ul>
              </section>
            ))}
            {extra.length > 0 && (
              <section>
                <h2 className="text-xs font-medium text-ink-faint">Added by you</h2>
                <ul className="mt-1 border-t border-line">{extra.map((code) => gradeRow(code, index.get(code)!.title, true))}</ul>
              </section>
            )}
            {addable.length > 0 && (
              <label className="block text-sm font-medium text-ink">
                Took an elective or another course?
                <select className={field} value="" onChange={(e) => e.target.value && setAdded((a) => [...a, e.target.value])}>
                  <option value="">Add a course…</option>
                  {addable.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ) : (
          <SkeletonRows label="Loading your courses" rows={5} />
        )}
        <div className="mt-7 flex flex-wrap items-center gap-2">
          <Next onClick={() => next()} disabled={needed.length > 0}>
            Next
          </Next>
          {stillLine}
        </div>
      </>
    );
  } else if (key === "drives") {
    /* ── 4 · have us handle your prep: drives ────────────────────────────── */
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">Now let us handle your prep. Any drives coming up?</h1>
        <p className="mt-2 text-ink-soft">
          Add the companies you're sitting and the date. We plan the way to your goal around them, and Today counts down
          to the next one.
        </p>
        <div className="mt-6">
          <DrivePicker
            drives={drives}
            onPending={setPendingDrive}
            addRef={addDriveRef}
            onChange={(nextDrives) => {
              setDrives(nextDrives);
              const seen = new Map(companies.map((c) => [c.company_id ?? c.name, c]));
              for (const d of nextDrives) {
                const id = d.company_id ?? d.label.split(" · ")[0]!;
                if (!seen.has(id)) seen.set(id, { name: d.label.split(" · ")[0]!, company_id: d.company_id ?? null });
              }
              setCompanies([...seen.values()]);
            }}
          />
        </div>
        <div className="mt-7 flex flex-wrap items-center gap-2">
          {/* A typed drive is added, never dropped (24 Dec audit, A15). "No drives yet" is an answer, not a skip,
              and reads as a quiet link: a main button that says "No" reads as a refusal. */}
          {pendingDrive ? (
            <>
              <Next
                onClick={() => {
                  const added = addDriveRef.current?.();
                  if (added) next({ drives: added });
                }}
                disabled={!pendingDrive.date}
              >
                Add {pendingDrive.label} and continue
              </Next>
              {!pendingDrive.date && (
                <p className="min-w-[12rem] flex-1 pl-2 text-sm leading-snug text-ink-faint">
                  Still needed: the date of the {pendingDrive.label} drive, or clear the name to go on without it.
                </p>
              )}
            </>
          ) : drives.length ? (
            <Next onClick={() => next()}>Continue</Next>
          ) : (
            <Skip onClick={() => next()}>No drives yet</Skip>
          )}
        </div>
      </>
    );
  } else if (key === "rhythm") {
    /* ── 4 · have us handle your prep: the pace, and why it matters ──────── */
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">How often will you show up?</h1>
        <p className="mt-2 text-ink-soft">
          The plan is ours; the discipline is yours. A few sessions every week, kept up, beat a weekend of cramming before
          a drive. Pick a pace you can keep, and Today shows how the week is going.
        </p>
        <div className="mt-6 grid grid-cols-4 gap-2">
          {GOAL_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={paceChosen && goal === option}
              onClick={() => {
                setGoal(option);
                setPaceChosen(true);
              }}
              className={`rounded-xl border px-3 py-3 text-center ${
                paceChosen && goal === option ? "border-brand bg-brand-soft text-ink" : "border-line bg-surface text-ink-soft hover:border-line-strong"
              }`}
            >
              <span className="block text-xl font-semibold" data-numeric>
                {option}
              </span>
              <span className="block text-2xs text-ink-faint">a week</span>
            </button>
          ))}
        </div>
        <label className="mt-6 block text-sm font-medium text-ink">
          Daily reminder <span className="font-normal text-ink-faint">(optional)</span>
          <input type="time" className={`${field} max-w-[10rem]`} value={reminder} onChange={(e) => setReminder(e.target.value)} />
        </label>
        {reminder && (
          <button
            type="button"
            onClick={() => downloadIcs("practice-reminder.ics", dailyReminderIcs(reminder, window.location.origin))}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand"
          >
            <Icon name="calendar" size={15} /> Add it to my calendar
          </button>
        )}
        {save.isError && (
          <p role="alert" className="mt-4 text-sm text-contested">
            That didn't save: {(save.error as Error).message}
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-2">
          {askConsent ? (
            <Next onClick={() => next()} disabled={needed.length > 0}>
              Next
            </Next>
          ) : (
            <Next onClick={saveAll} disabled={needed.length > 0 || save.isPending || settingGoal || profile.isLoading}>
              {save.isPending || settingGoal ? "Saving…" : "Finish"}
            </Next>
          )}
          {stillLine}
        </div>
      </>
    );
  } else {
    /* ── 4 · save your progress — asked where it applies ─────────────────── */
    body = (
      <>
        <h1 className="text-title font-semibold text-ink">Save your progress?</h1>
        <p className="mt-2 text-ink-soft">So every interview builds your skill graph — and the next one knows what to ask.</p>
        <div className="panel mt-6 space-y-4 p-6 text-[0.9375rem] leading-relaxed text-ink-soft">
          <p className="flex gap-3">
            <Icon name="document" size={18} className="mt-0.5 shrink-0 text-brand" />
            <span>
              <span className="font-medium text-ink">What we keep:</span> your answers, how each was marked, and the
              skill graph built from them. To ask questions and mark answers, your answers are sent to AI providers (Groq
              and NVIDIA); when the voice service is on, a spoken answer's recording also goes to Groq to be written out,
              and is not kept after that.
            </span>
          </p>
          <p className="flex gap-3">
            <Icon name="target" size={18} className="mt-0.5 shrink-0 text-brand" />
            <span>
              <span className="font-medium text-ink">Why:</span> to pick your next questions and to show you what's
              improving. Placement staff see counts, never your answers.
            </span>
          </p>
          <p className="flex gap-3">
            <Icon name="trash" size={18} className="mt-0.5 shrink-0 text-brand" />
            <span>
              <span className="font-medium text-ink">Your call:</span> download your skill graph, or delete everything
              you've done here, from Settings › Your data, any time.
            </span>
          </p>
        </div>
        {(grant.isError || save.isError) && (
          <p role="alert" className="mt-4 text-sm text-contested">
            That didn't save: {((grant.error ?? save.error) as Error).message}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Next
            onClick={() => grant.mutate(undefined, { onSuccess: saveAll })}
            disabled={grant.isPending || save.isPending || settingGoal}
          >
            {grant.isPending || save.isPending || settingGoal ? "Saving…" : "Yes, save my progress"}
          </Next>
          {/* One pending state for both choices (24 Dec audit, A81): "Not now" stayed clickable while "Yes" was
              saving, so the sheet could say "not saved" with consent granted. */}
          <Skip
            onClick={() => {
              if (grant.isPending || save.isPending || settingGoal) return;
              setDeclined(true);
              saveAll();
            }}
          >
            Not now
          </Skip>
        </div>
        <p className="mt-4 text-xs text-ink-faint">
          Without it you can still practise and read your notes; your skill graph just won't fill in.
        </p>
      </>
    );
  }

  return (
    <>
      {/* The pass stays mounted from step to step, so it drops in once. */}
      <div className="cp-layout">
        <CandidatePass name={name} reached={MILESTONE_OF[key]} lines={lines} />
        {/* The encouraging line for this milestone (the owner, 2026-12-22); the card holds only the answers. */}
        <Step
          milestone={MILESTONE_OF[key]}
          cheer={MILESTONE_OF[key] === 1 ? aimLine(role) : MILESTONE_OF[key] === 2 ? whereLine({ handles, repo, justStarting, notCoding }) : ""}
          onBack={at > 0 ? back : undefined}
        >
          <div key={key}>
            {/* A failed save is said where the student is, never only on the pass (24 Dec audit, A13): at the top of
                the step, because the live walk found it below Next, off screen on the long courses step. */}
            {(linkProfiles.isError || submitRepo.isError) && (
              <p role="alert" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                We couldn't save your{" "}
                {linkProfiles.isError && submitRepo.isError
                  ? "coding profiles and GitHub repository"
                  : linkProfiles.isError
                    ? "coding profiles"
                    : "GitHub repository"}{" "}
                just now.
                <button
                  type="button"
                  className="font-medium text-brand underline-offset-2 hover:underline"
                  onClick={() => {
                    const clean = Object.fromEntries(
                      CODING_SITES.map((site) => [site, (handles[site] ?? "").trim()]).filter(([, v]) => v),
                    );
                    if (linkProfiles.isError && Object.keys(clean).length) linkProfiles.mutate(clean);
                    if (submitRepo.isError && repo.trim()) submitRepo.mutate(repo.trim());
                  }}
                >
                  Try again
                </button>
              </p>
            )}
            {body}
          </div>
        </Step>
      </div>
    </>
  );
}
