/**
 * The platform shell.
 *
 * PORTS.txt has reserved :5173 for this since day one — "the shell: every built
 * module UI mounted ... a student never hops between ports". This is that file.
 *
 * ── How the modules get here ────────────────────────────────────────────────
 *
 * Each module exports a route tree from its own `src/routes.tsx`, and its own
 * `standalone.tsx` mounts exactly the same tree with providers around it. The
 * modules' vite configs already say what that implies: "when the platform shell
 * exists it mounts the same src/routes.tsx — the components are identical
 * either way, so what you fix here is what students get." Nothing is
 * re-implemented here and nothing is copied.
 *
 * ── The two collisions, and why they are handled the way they are ───────────
 *
 * The module route trees are flat and absolute, and they were authored without
 * a shell to nest under. React Router will not mount an absolute child path
 * beneath a prefix, so prefixing (`/m13/score`) would mean rewriting four
 * modules' routes and every internal `navigate()` with them. Every path is
 * disjoint except two cases, so they are mounted flat and the two are resolved:
 *
 *   · M01 and M02 both claimed the index route. Since 2026-10-04 their front
 *     doors are /resume and /jd everywhere (each standalone app redirects its
 *     index there), so both trees mount whole like the others.
 *
 *   · All four claim /deps. Only M13's is mounted; the shell's own /system
 *     page reads every module at once, which is the view that is actually
 *     worth having and that no single module can render.
 */
import { Component, StrictMode, useEffect, useMemo, useRef, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Navigate,
  Route,
  RouterProvider,
  Routes,
  ScrollRestoration,
  createBrowserRouter,
  useLocation,
  useRouteError,
} from "react-router-dom";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";

import { MODULES, api, candidateIdOf, canReview, isStaff, useSession } from "@ai/core";
import { m01Routes } from "@ai/m01";
import { m02Routes, useSavedJobs } from "@ai/m02";
import { m03Routes } from "@ai/m03";
import { m04Routes, usePracticeConsent, useProfile } from "@ai/m04";
import { MockTargetsContext, OtherPracticeContext, createM06Routes, type MockTarget } from "@ai/m06";
import { isM09Room, m09Paths, m09Routes } from "@ai/m09";
import { m10Routes } from "@ai/m10";
import { m11Routes } from "@ai/m11";
import { m13Routes } from "@ai/m13";
import { m17Routes } from "@ai/m17";
import { IntegritySession, m18Routes } from "@ai/m18";
import { m15Routes } from "@ai/m15";
import { NotesCounsel, m16Routes } from "@ai/m16";
import { m20Routes } from "@ai/m20";
import { Rovix } from "@ai/m21";
import { m22Routes } from "@ai/m22";
import { m24Routes } from "@ai/m24";

import { useOtherPractice } from "./lib/otherPractice";
import { AiKeyNotice } from "./ui/AiKeyNotice";
import { BugBar } from "./ui/BugBar";
import { Frame, type FrameNavGroup, type FrameNavItem } from "./ui/Frame";
import { Answers } from "./pages/Answers";
import { QuestionReview } from "./pages/QuestionReview";
import { GroupDiscussion, useGroupDiscussionStatus } from "./pages/GroupDiscussion";
import { Help } from "./pages/Help";
import { Analysis } from "./pages/Analysis";
import { History } from "./pages/History";
import { Shelf, type ShelfTool } from "./pages/Shelf";
import { Home } from "./pages/Home";
import { NotBuilt } from "./pages/NotBuilt";
import { NotFound } from "./pages/NotFound";
import { Practice } from "./pages/Practice";
import { Settings } from "./pages/Settings";
import { SignIn } from "./pages/SignIn";
import { Welcome } from "./pages/Welcome";
import { readEmail } from "./lib/account";
import { isGuestVisit } from "./lib/guest";
import { countdownLabel, daysUntil } from "./lib/goals";
import { initAccent } from "./lib/accent";
import { initButtons } from "./lib/buttons";
import { initLogoTint } from "./lib/logoTint";
import { initPalette } from "./lib/palette";
import { initTheme } from "./lib/theme";
import { Audit } from "./pages/Audit";
import { Checkpoint } from "./pages/Checkpoint";
import { DsaRoadmap } from "./pages/DsaRoadmap";
import { LiveCodingPage } from "./pages/LiveCodingPage";
import { System } from "./pages/System";
import { SystemDesign } from "./pages/SystemDesign";
import { GD_WEB } from "./lib/gd";
import { SDC_WEB } from "./lib/sdc";
import { noticeRefusal, watchSignIn } from "./lib/watchSignIn";
// The typeface, bundled rather than fetched: a demo laptop with no network
// must render the same page (see theme.css).
import "@fontsource-variable/inter";
import "@fontsource/lora/400-italic.css";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
// One stylesheet, one token set. See theme.css for why none of the module
// theme files are imported here.
import "./theme.css";

/*
  Ordered by how often a student goes there, not by the journey (2026-10-04).
  It used to read Prepare: Today, Resume, Job description, Companies, then
  Practise: Mock interview… — Today filed under "Prepare", and the thing a
  student does every day fifth. Setup is done once; it goes last. The first
  group has no label: Today and the interview are the product.
  `match` keeps the parent lit on child routes - /resumes/:id belongs to Resume.
*/
const TODAY: FrameNavItem = { to: "/", label: "Today", icon: "compass" };
const COMPANIES: FrameNavItem = { to: "/companies", label: "Companies", icon: "building" };
const JD: FrameNavItem = { to: "/jd", label: "Job description", icon: "listChecks", match: "/jds" };
/* M20 (2026-10-28): a student's courses and their material, browsed the way
   the university files them; staff curate it, so it is theirs to browse too. */
const LIBRARY: FrameNavItem = { to: "/library", label: "Course library", icon: "layers" };

/* One icon a page (21 Dec live run, #146): folded, the rail is only icons, and Today and Your mentor
   were the same compass, Live coding and the DSA route map the same brackets, and four more pairs. */
/*
  The rail: seven places, not twenty-four (24 Dec audit, A56; agreed as a trial). Practise, Progress and Prepare are
  shelf pages (pages/Shelf.tsx) holding the tools that used to fill the rail, so a new module gets a row there, not a
  rail item. "My answers" and History sit with Interview (the agreed amendment). STUDENT_PLACES keeps every page for
  the top bar's name, the tab title and Ctrl+K, which still reaches every screen.
*/
const PRACTISE_TOOLS: ShelfTool[] = [
  // M14, framed from its own app (pages/GroupDiscussion.tsx).
  { to: "/gd", label: "Group discussion", icon: "users", line: GD_WEB ? "Three to five AI peers, one topic, and your turn to speak." : "We are working on bringing it to this site." },
  // M20: examined on your own course material — a lab exam, a viva voce.
  { to: "/viva", label: "Viva practice", icon: "student", line: "Questioned on your own course material, like a lab viva." },
  // M07 (2026-11-04): write code, run it in the sandbox, get scored (pages/LiveCodingPage.tsx).
  { to: "/code", label: "Live coding", icon: "code", line: "Write the code, run the tests, and talk through your approach." },
  // M17: short spoken drills on the one habit that costs you most (pages from @ai/m17).
  { to: "/coach", label: "Communication coach", icon: "quote", line: "Short spoken drills on the habit that costs you most." },
  { to: "/oa", label: "Aptitude practice", icon: "scales", line: "Timed sections, the way an online assessment runs them." },
  // M08's story track (pages/SystemDesign.tsx): the System Design IRL series, and a Practice tab framing M08's canvas
  // (its own server, 8108).
  { to: "/system-design", label: "System design", icon: "monitor", line: SDC_WEB ? "Episodes from real systems, then design one yourself." : "Short episodes on how real systems are built." },
];
const PROGRESS_TOOLS: ShelfTool[] = [
  // M24 (2026-12-03): the Fortnight and Monthly Reports, every 2nd and 4th Monday by default.
  { to: "/reports", label: "Your reports", icon: "chart", line: "Your fortnight and your month, in words." },
  { to: "/skills", label: "Skill graph", icon: "graph", line: "Every topic you've been asked, with your own answer behind each." },
  // M07 (2026-11-03): the whole of DSA as a route map, mapped to the student's syllabus ("route map", not "roadmap", #22).
  { to: "/roadmap", label: "DSA route map", icon: "cornerDownRight", line: "Data structures and algorithms, mapped to your syllabus." },
];
const PREPARE_TOOLS: ShelfTool[] = [
  { to: "/companies", label: "Companies", icon: "building", line: "How each company interviews, from students who sat it." },
  { to: "/jd", label: "Job description", icon: "listChecks", line: "Paste a job description and see what it asks of you." },
  { to: "/resume", label: "Resume", icon: "document", line: "Your resume as the panel reads it." },
  { to: "/library", label: "Course library", icon: "layers", line: "Your courses and their material, by semester." },
  { to: m09Paths.today(), label: "Today in AI", icon: "zap", line: "The day's top AI research, for AI-lab interviews." },
  { to: "/github", label: "GitHub projects", icon: "gitBranch", line: "Your repositories, and what a panel will ask about them." },
  // M18: see what a proctored test would notice, and your own sessions.
  { to: "/integrity", label: "Integrity check", icon: "shield", line: "See what a proctored test would notice." },
];
const shelfMatch = (tools: ShelfTool[]) => tools.map((tool) => tool.to);
/** The names under a shelf in the rail (26 Dec, amending A56): seven places still, and what each one holds in sight. */
const shelfInside = (tools: ShelfTool[]) => tools.map(({ to, label }) => ({ to, label }));
/** The pages inside Interview: named under it in the rail, and places of their own. */
const INTERVIEW_PAGES: FrameNavItem[] = [
  // M06's library (2026-10-23): questions starred, and the ones an interview marked worth another go.
  { to: "/mock/library", label: "Question library", icon: "star" },
  // A student's "evaluation" is their own marked answers (2026-10-04).
  { to: "/answers", label: "My answers", icon: "checkCircle", match: "/turns" },
  { to: "/history", label: "History", icon: "clock" },
];
const INTERVIEW: FrameNavItem = {
  to: "/mock", label: "Interview", icon: "mic", match: ["/answers", "/turns", "/history"],
  inside: INTERVIEW_PAGES.map(({ to, label }) => ({ to, label })),
};
const STUDENT_NAV: FrameNavGroup[] = [
  {
    label: "",
    items: [
      TODAY,
      // M22 (2026-11-13): the career goal every other page works toward.
      { to: "/goals", label: "Your goals", icon: "target" },
    ],
  },
  {
    label: "Train",
    whole: true,
    items: [
      INTERVIEW,
      { to: "/practise", label: "Practise", icon: "zap", match: shelfMatch(PRACTISE_TOOLS), inside: shelfInside(PRACTISE_TOOLS) },
    ],
  },
  {
    label: "Grow",
    whole: true,
    items: [
      // M16 (2026-10-29): the talk after the report card.
      { to: "/counsel", label: "Your mentor", icon: "sparkles" },
      { to: "/progress", label: "Progress", icon: "chart", match: shelfMatch(PROGRESS_TOOLS), inside: shelfInside(PROGRESS_TOOLS) },
      { to: "/prepare", label: "Prepare", icon: "layers", match: [...shelfMatch(PREPARE_TOOLS), "/jds", "/resumes", m09Paths.home], inside: shelfInside(PREPARE_TOOLS) },
    ],
  },
];
/** Every page a student goes to: the rail's, the shelves' tools, and the pages inside Interview. */
const STUDENT_PLACES: FrameNavItem[] = [
  TODAY,
  { to: "/goals", label: "Your goals", icon: "target" },
  { to: "/mock", label: "Mock interview", icon: "mic" },
  ...INTERVIEW_PAGES,
  { to: "/counsel", label: "Your mentor", icon: "sparkles" },
  { to: "/practise", label: "Practise", icon: "zap" },
  ...PRACTISE_TOOLS.map(({ to, label, icon }) => ({ to, label, icon, ...(to === "/coach" ? { match: "/coach" } : to === "/oa" ? { match: "/oa" } : {}) })),
  { to: "/progress", label: "Progress", icon: "chart" },
  ...PROGRESS_TOOLS.map(({ to, label, icon }) => ({ to, label, icon, ...(to === "/reports" ? { match: "/reports" } : {}) })),
  { to: "/prepare", label: "Prepare", icon: "layers" },
  COMPANIES,
  JD,
  { to: m09Paths.today(), label: "Today in AI", icon: "zap", match: m09Paths.home },
  { to: "/resume", label: "Resume", icon: "document", match: "/resumes" },
  LIBRARY,
  { to: "/github", label: "GitHub projects", icon: "gitBranch" },
  { to: "/integrity", label: "Integrity check", icon: "shield" },
];

/** The phone's tab bar, per role: the four places each goes most. */
// A56 (agreed amendment): Today, Interview, Practise, then More.
const STUDENT_TABS: FrameNavItem[] = [
  TODAY,
  INTERVIEW,
  { to: "/practise", label: "Practise", icon: "zap", match: shelfMatch(PRACTISE_TOOLS) },
];
const STAFF_TABS: FrameNavItem[] = [
  TODAY,
  { to: "/review", label: "Review", icon: "shield" },
  COMPANIES,
  { to: "/system", label: "System", icon: "monitor" },
];

/*
  Staff screens, listed only for the roles the backends let in
  (`require_role`, Platform_Core v0.12.0). The routes themselves stay mounted
  for everyone: a student who follows a link gets the module's sentence about
  what the page is, and the backend's 403, rather than a 404.
*/
const QUESTION_REVIEW_NAV: FrameNavItem = { to: "/questions/review", label: "Question review", icon: "listChecks" };
const PLACEMENT_NAV: FrameNavItem[] = [
  { to: "/review", label: "Review queue", icon: "shield" },
  QUESTION_REVIEW_NAV,
  { to: "/ops", label: "Operations", icon: "zap" },
  { to: "/score", label: "Evaluation bench", icon: "scales" },
];
const ADMIN_NAV: FrameNavItem[] = [
  { to: "/disputes", label: "Disputes", icon: "scales" },
  // M18: only an administrator may read the queue (its backend refuses anyone else).
  { to: "/integrity/review", label: "Integrity appeals", icon: "shield" },
  { to: "/raters", label: "Raters", icon: "users" },
  { to: "/outbox", label: "Evaluation outbox", icon: "send" },
];
/* Staff only (2026-10-04): module health is the operator's view, and in a
   student's menu it read as the platform showing its wiring. */
const PLATFORM_NAV: FrameNavItem[] = [
  { to: "/analysis", label: "Platform analysis", icon: "chart" },
  { to: "/system", label: "System", icon: "monitor" },
  { to: "/audit", label: "Audit", icon: "shield" },
];

/** Screens a brand-new student may reach before the welcome step is done. */
const BEFORE_WELCOME = new Set(["/welcome", "/signin", "/settings", "/help"]);

/** A page drawn outside the Frame names the tab itself: the welcome said
 *  "Today" and a signed-out tab kept the last page's name (21 Dec live run,
 *  #4 and #140). The Frame names every page inside it. */
function Titled({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · WePrepare`;
  }, [title]);
  return <>{children}</>;
}

/*
  A student's own pages: the student menu less what staff browse too, and the
  student screens no menu lists. Staff are nobody's candidate, so these had
  nothing to show them, and drew a student's first-run screen instead — "Let's
  start with your resume" to a placement officer (2026-10-13 crawl). The
  developer's status page under /mock is theirs.
*/
const STUDENT_ONLY = [
  ...STUDENT_PLACES
    .filter((item) => item !== TODAY && item !== COMPANIES && item !== JD && item !== LIBRARY)
    .map((item) => item.to),
  "/resumes",
  "/me",
  "/skipped",
  m09Paths.home,
];
const STAFF_TOO = new Set(["/mock/system", "/integrity/review"]);

function isStudentOnly(path: string): boolean {
  if (STAFF_TOO.has(path)) return false;
  return STUDENT_ONLY.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function StudentOnlyNotice() {
  return (
    <div className="mx-auto max-w-xl py-16">
      <h1 className="text-title font-semibold text-ink">This is a student's page.</h1>
      <p className="mt-3 text-ink-soft">
        Staff see the cohort's counts, never one student's record. Your queues are on Today.
      </p>
    </div>
  );
}

/** The question-review screen: staff and the dedicated reviewer role. */
function ReviewerOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  if (canReview(session)) return <>{children}</>;
  return (
    <div className="mx-auto max-w-xl py-16">
      <h1 className="text-title font-semibold text-ink">This page is for question reviewers.</h1>
      <p className="mt-3 text-ink-soft">Everything you need is in the menu.</p>
    </div>
  );
}

/** A staff-only screen, for a student who follows a link to one. */
function StaffOnly({ children }: { children: ReactNode }) {
  const session = useSession();
  if (isStaff(session) || session?.role === "admin") return <>{children}</>;
  return (
    <div className="mx-auto max-w-xl py-16">
      <h1 className="text-title font-semibold text-ink">This page is for the placement cell.</h1>
      <p className="mt-3 text-ink-soft">Everything you need is in the menu.</p>
    </div>
  );
}

/**
 * One module's crash is one screen's problem. Without this, an exception in
 * any mounted module unmounted the whole tree and left a blank page - which is
 * what M02's job-description screen did in the shell until 2026-10-03. Keyed
 * on the route, so leaving the broken screen clears it.
 */
class ScreenBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("A screen failed:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-2xl py-16">
        <div className="panel p-8">
          <p className="rule-label">Something broke on this screen</p>
          <h1 className="mt-2 text-title font-semibold text-ink">This screen hit an error.</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">
            The rest of the platform is fine — pick another screen from the menu, or reload
            this one.
          </p>
          <pre className="mt-5 overflow-x-auto rounded-lg bg-surface-sunken p-3 font-mono text-xs text-ink-soft">
            {this.state.error.message}
          </pre>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-brand-gradient mt-5 rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-glow"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }
}

/**
 * The last line of defence: an error outside every screen (the frame itself,
 * the session hooks) used to reach React Router's developer page — "Hey
 * developer", a stack trace — in front of a student. This one stands without
 * the frame, since the frame may be what failed.
 */
function AppCrashed() {
  const error = useRouteError();
  useEffect(() => console.error("The app failed:", error), [error]);
  const message = error instanceof Error ? error.message : String(error ?? "");
  return (
    <div className="grid min-h-(--under-bug-bar) place-items-center px-4">
      <div className="panel w-full max-w-lg p-8">
        <p className="rule-label">Something went wrong</p>
        <h1 className="mt-2 text-title font-semibold text-ink">The platform hit an error.</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          Nothing you saved is lost. Reload to carry on; if it happens again, send the message
          below to the WePrepare team, at weprepare.tech/contact.
        </p>
        {message && (
          <pre className="mt-5 overflow-x-auto rounded-lg bg-surface-sunken p-3 font-mono text-xs text-ink-soft">
            {message}
          </pre>
        )}
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-brand-gradient rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-glow"
          >
            Reload
          </button>
          <a
            href="/"
            className="rounded-lg border border-line bg-surface px-4 py-2 text-sm text-ink hover:border-line-strong"
          >
            Go to Today
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * Modules with no UI yet get a named placeholder rather than a dead link.
 * Derived by subtraction from core's registry, because the registry's own
 * `live` flags are stale — it still marks M01, M02 and M13 as unbuilt.
 */
const BUILT = new Set(["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09", "M10", "M11", "M13", "M14", "M15", "M16", "M17", "M18", "M20"]);
const PLACEHOLDERS = MODULES.filter((m) => !BUILT.has(m.id));

/*
  After an interview, the mentor (M16) floats over the notes — the talk when
  one is due, and "go through these notes with me" — and only once the
  interview has ENDED: the ended room at /mock/<id> and the notes at
  /mock/<id>/report (where "See the notes", Today and History all lead), never
  during a live interview, where a card would pull the student out of the room.
*/
/** The interview on this page, if the page is one (/mock/<id>, or its notes at /mock/<id>/report), and its status. */
function useInterviewOnPage() {
  const location = useLocation();
  const match = /^\/mock\/([0-9a-f-]{36})(\/report)?$/.exec(location.pathname);
  const sid = match?.[1];
  const notes = !!match?.[2];
  const status = useQuery({
    queryKey: ["shell", "interview-status", sid],
    queryFn: () => api.get<{ status: string }>(`/v1/interviews/${sid}`),
    enabled: !!sid,
    refetchInterval: (query) => (query.state.data?.status === "ended" ? false : 5000),
  });
  return { sid, notes, status: status.data?.status };
}

function AfterInterviewNudge() {
  const { sid, status } = useInterviewOnPage();
  if (!sid || status !== "ended") return null;
  return <NotesCounsel sessionId={sid} />;
}

/*
  A room is live: an interview room that has not ended (its notes page at
  /mock/<id>/report never is), a viva's room, or a group discussion. Rovix goes quiet
  there - a small still globe, no bubbles - because a card mid-answer pulls a
  student out of the room, and the room's own controls sit in that corner.
*/
function useInRoom(): boolean {
  const location = useLocation();
  const { sid, notes, status } = useInterviewOnPage();
  // `/gd` frames GD's own full-screen app, so it is a room - unless GD is not answering: the offline notice is an
  // ordinary page, and a student on it needs the menu to go anywhere else.
  const gd = useGroupDiscussionStatus(location.pathname === "/gd");
  if (sid) return !notes && status !== "ended";
  // A21 (24 Dec audit): quiet on the plan too (the tour offer opened over "Start the interview") and in a timed
  // aptitude section, where a bubble costs the student seconds.
  if (/^\/mock\/[0-9a-f-]{36}\/plan$/.test(location.pathname)) return true;
  if (/^\/oa\/attempt\/[^/]+$/.test(location.pathname)) return true;
  if (/^\/viva\/[^/]+$/.test(location.pathname)) return !/^\/viva\/(new|progress)$/.test(location.pathname);
  return isM09Room(location.pathname) || (location.pathname === "/gd" && !gd.offline);
}

/*
  The theme, before the first paint (lib/theme.ts). The frame's toggle used to
  be the only thing that set it, so a screen rendered without the frame
  (sign-in, signed out) fell through to the OS preference. Dark by default.
*/
initTheme();
initPalette();
initAccent();
initButtons();
initLogoTint();

watchSignIn();

const queryClient = new QueryClient({
  // A refused request may mean the 12-hour sign-in is over: then the student is asked to sign in again.
  queryCache: new QueryCache({ onError: noticeRefusal }),
  mutationCache: new MutationCache({ onError: noticeRefusal }),
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

/**
 * The routes, as whoever is signed in.
 *
 * Signed out, every address shows the sign-in screen and remembers where it
 * was headed. Switching people clears the query cache and remounts every
 * screen (the `key`): the previous person's answers are never shown to the
 * next one, even for the second it takes a refetch to land.
 */
function App() {
  const session = useSession();
  const location = useLocation();
  const who = session ? `${session.role}:${session.subject}` : "";
  const previous = useRef(who);
  const candidate = candidateIdOf(session);
  const consent = usePracticeConsent(candidate);
  const profile = useProfile(candidate);
  const inRoom = useInRoom();

  // What the interview setup can plan FOR: the drives this student told us
  // about that M15 knows the format of, and the jobs they saved (26 Dec).
  // M06 reads these through its context.
  const interviewing = location.pathname.startsWith("/mock") && !inRoom;
  const jobs = useSavedJobs(interviewing && candidate ? candidate : undefined);
  const others = useOtherPractice(candidate, location.pathname.startsWith("/mock/for/"));
  const targets = useMemo<MockTarget[]>(
    () => [
      ...(profile.data?.drives ?? [])
        .filter((d) => d.company_id && d.drive_id && daysUntil(d.date) >= 0)
        .map((d) => ({
          key: `drive:${d.drive_id}`,
          label: d.label,
          sub: `Drive ${countdownLabel(daysUntil(d.date))}`,
          params: { company: d.company_id!, drive: d.drive_id!, label: d.label },
        })),
      ...(jobs.data ?? []).map((job) => ({
        key: `jd:${job.jd_id}`,
        label: job.title,
        sub: "Job description you saved",
        params: { jd: job.jd_id, label: job.title },
      })),
    ],
    [profile.data, jobs.data],
  );

  useEffect(() => {
    if (previous.current !== who) {
      previous.current = who;
      queryClient.clear();
    }
  }, [who]);

  if (!session && location.pathname !== "/signin") {
    return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  }
  if (!session) {
    return (
      <Titled title="Sign in">
        <SignIn />
      </Titled>
    );
  }

  // A brand-new student — no consent and never welcomed — starts at the
  // welcome step. Consent first, because without it no interview moves their
  // skill graph (M04, FR-4.20) and nothing else on the platform reached it.
  if (
    candidate &&
    consent.isSuccess &&
    profile.isSuccess &&
    !consent.data &&
    !profile.data.onboarded_at &&
    !isGuestVisit(session.subject) &&
    !BEFORE_WELCOME.has(location.pathname)
  ) {
    return <Navigate to="/welcome" replace />;
  }
  if (location.pathname === "/welcome") {
    return (
      <Titled title="Welcome">
        <div className="min-h-(--under-bug-bar) px-4 py-10">
          <Welcome />
        </div>
      </Titled>
    );
  }

  const reviewerOnly = session.role === "reviewer";
  const staffRole = isStaff(session) || session.role === "admin" || reviewerOnly;
  const staff = [
    ...(reviewerOnly ? [QUESTION_REVIEW_NAV] : []),
    ...(isStaff(session) ? PLACEMENT_NAV : []),
    ...(session.role === "admin" ? ADMIN_NAV : []),
  ];
  /*
    Staff lead with their own work. Resume, My answers, the skill graph and
    history are a student's own — staff are nobody's candidate, so those pages
    had nothing for them and pushed their queues below the fold.
  */
  const nav: FrameNavGroup[] = staffRole
    ? [
        { label: "", items: [TODAY] },
        { label: "Staff", items: staff },
        ...(reviewerOnly
          ? []
          : [{ label: "Browse", items: [COMPANIES, JD, LIBRARY] }, { label: "Platform", items: PLATFORM_NAV }]),
      ]
    : STUDENT_NAV;

  return (
    <>
    <Frame groups={nav} tabs={staffRole ? STAFF_TABS : STUDENT_TABS} places={staffRole ? undefined : STUDENT_PLACES} focus={inRoom}>
      <MockTargetsContext.Provider value={targets}>
      <OtherPracticeContext.Provider value={others}>
      {/* Students can start model work from nested pages and deep links.
          Today places its own notice under the greeting. Keep rooms clear. */}
      {candidate && !inRoom && location.pathname !== "/" && !BEFORE_WELCOME.has(location.pathname) && (
        <AiKeyNotice candidate={candidate} className="mb-6" />
      )}
      <ScreenBoundary key={`${who}${location.pathname}`}>
      {staffRole && isStudentOnly(location.pathname) ? (
        <StudentOnlyNotice />
      ) : (
      <Routes key={who}>
        <Route path="/signin" element={<SignIn />} />
        <Route path="/" element={<Home />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/history" element={<History />} />
        {/* The shelves (24 Dec audit, A56). */}
        <Route path="/practise" element={<Shelf title="Practise" intro="Every way to practise besides a mock interview. The two you used last are on top." tools={PRACTISE_TOOLS} />} />
        <Route path="/progress" element={<Shelf title="Progress" intro="How you've been doing, from your reports to every topic you've answered." tools={PROGRESS_TOOLS} />} />
        <Route path="/prepare" element={<Shelf title="Prepare" intro="What to read and set up before a drive: companies, the job, your resume and projects." tools={PREPARE_TOOLS} />} />
        <Route path="/answers" element={<Answers />} />
        <Route path="/help" element={<Help />} />
        <Route path="/analysis" element={<StaffOnly><Analysis places={STUDENT_PLACES} /></StaffOnly>} />
        <Route path="/system" element={<StaffOnly><System /></StaffOnly>} />
        <Route path="/audit" element={<StaffOnly><Audit /></StaffOnly>} />
        <Route path="/questions/review" element={<ReviewerOnly><QuestionReview /></ReviewerOnly>} />
        {/* M15's "Practise this now" hands a topic to /practice; here that is
            M06's focused interview on it (pages/Practice.tsx). */}
        <Route path="/practice" element={<Practice />} />
        <Route path="/roadmap" element={<DsaRoadmap />} />
        <Route path="/roadmap/checkpoint/:id" element={<Checkpoint />} />
        <Route path="/code" element={<LiveCodingPage />} />
        {/* M14 is a Next.js app with its own backend: framed, not mounted.
            /m14 is the registry's path for it, kept as a way in. */}
        <Route path="/gd" element={<GroupDiscussion />} />
        <Route path="/m14" element={<Navigate to="/gd" replace />} />
        <Route path="/system-design" element={<SystemDesign />} />

        {/* Every module mounts whole. M01 and M02 used to claim the index, so
            only two of their screens were mounted by name and every other page
            they link to — a resume's "check against a job", its audit, the
            JD match — bounced to Today. Since 2026-10-04 their front doors
            live at /resume and /jd in both places. */}
        {m01Routes}
        {m02Routes}
        {m03Routes}
        {m04Routes}
        {createM06Routes(IntegritySession)}
        {m09Routes}
        {m10Routes}
        {m11Routes}
        {m13Routes}
        {m15Routes}
        {m16Routes}
        {m17Routes}
        {m18Routes}
        {/* /m18 is the registry's path for it, kept as a way in. */}
        <Route path="/m18" element={<Navigate to="/integrity" replace />} />
        {m20Routes}
        {m22Routes}
        <Route path="/m09" element={<Navigate to={m09Paths.today()} replace />} />
        {/* Both are open under their own names; the registry's paths said "on its way". */}
        <Route path="/m07" element={<Navigate to="/code" replace />} />
        <Route path="/m08" element={<Navigate to="/system-design" replace />} />
        {m24Routes}

        {PLACEHOLDERS.map((m) => (
          <Route key={m.id} path={m.path} element={<NotBuilt name={m.name} blurb={m.blurb} />} />
        ))}

        <Route path="*" element={<NotFound />} />
      </Routes>
      )}
      </ScreenBoundary>
      {!staffRole && <AfterInterviewNudge />}
      </OtherPracticeContext.Provider>
      </MockTargetsContext.Provider>
    </Frame>
    {/* M21, beside the frame and not in it: the frame keys its <main> on the
        path, so anything inside remounts on every navigation - and a tour
        that moved to the next page forgot it was running (2026-11-03). He
        walks the menu this person has, and lifts himself above the mentor's
        card when it shares his corner. */}
    {/* A person's name only: the demo desks are named "Placement cell" and "Operations", and Rovix
        greeted the placement officer "Hi Placement!" (21 Dec live run, #140). A session signed in by
        email carries a person's name; a demo desk has no email. */}
    <Rovix nav={nav} quiet={inRoom} name={profile.data?.display_name || (readEmail() ? session.name : undefined)} />
    </>
  );
}

/*
  A data router around the whole app (2026-10-16), for two things a
  BrowserRouter cannot do:

  · Page transitions. A navigation is a view transition: the old page fades
    as the new one rises, and the rail's highlight slides (theme.css). Links
    in nineteen modules do not ask for one, so the router's own `navigate`
    asks for every navigation; a caller that says `viewTransition: false`
    still gets none.
  · Scroll. A page opened from halfway down another opened halfway down too;
    ScrollRestoration starts a new page at the top and puts Back where it was.

  One splat route renders the App as it was, so every module's <Routes>
  mounts underneath unchanged.
*/
const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <>
        <BugBar />
        <App />
        <ScrollRestoration />
      </>
    ),
    errorElement: (
      <>
        <BugBar />
        <AppCrashed />
      </>
    ),
  },
]);
/*
  Two navigations close together (Start the interview → the room, which then
  settles its own address) skip the first transition, and the browser rejects
  that transition's promise, which React Router never awaits. A page that
  takes over four seconds to render times its transition out the same way.
  Either way the navigation completes and only the animation is dropped, so
  these two are the only rejections silenced here.
*/
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  if (
    reason instanceof DOMException &&
    (reason.name === "AbortError" || reason.name === "TimeoutError") &&
    /transition/i.test(reason.message)
  ) {
    event.preventDefault();
  }
});
type NavigateOptions = Parameters<typeof router.navigate>[1] & { viewTransition?: boolean };
const navigateWithoutTransition = router.navigate.bind(router);
router.navigate = ((to: Parameters<typeof router.navigate>[0], opts?: NavigateOptions) =>
  typeof to === "number"
    ? navigateWithoutTransition(to)
    : navigateWithoutTransition(to, {
        ...opts,
        // Round 3: pages change at once; a caller can still ask for a transition.
        viewTransition: opts?.viewTransition ?? false,
      })) as typeof router.navigate;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
