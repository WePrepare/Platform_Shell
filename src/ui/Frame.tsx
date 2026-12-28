/**
 * The one frame the product has.
 *
 * ── Shape ───────────────────────────────────────────────────────────────────
 * A rail on the left, permanently, and a content area that uses the window,
 * with a glass bar across its top that says where you are. The rail is dark
 * for the reason M15 gave when it built one: it pins the chrome to one edge
 * and leaves the reading column the only bright surface.
 *
 * ── 2026-10-03 ──────────────────────────────────────────────────────────────
 * Rebuilt for the product to read as current rather than as a 1990s intranet:
 * real icons from core's set instead of ◆ ▤ ◈ glyphs (which every OS draws
 * differently), navigation grouped by what the student is doing, an account
 * card with who is signed in, and a top bar that names the screen. Nothing a
 * module renders changed; this is chrome.
 *
 * ── The contextual half ─────────────────────────────────────────────────────
 * M15 publishes the current company and its sections rather than drawing them
 * (see that module's `ui/embed.ts`), so the rail carries platform navigation
 * above the rule and wherever-you-are navigation below it.
 *
 * ── 2026-10-04 ──────────────────────────────────────────────────────────────
 * On a phone the rail became an eight-item sideways strip under the top bar.
 * It is now a bottom tab bar — Today, Interview, Skills, Companies, More —
 * the shape every app a student uses has, in thumb reach; "More" opens the
 * rest. The account card shows the student's name and email rather than a
 * truncated id, and holds Settings and Help. Single-key shortcuts (N, G then
 * S, ?) sit beside ⌘K.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";

import {
  Icon,
  ROLE_LABEL,
  candidateIdOf,
  useSession,
  type IconName,
  type Session,
} from "@ai/core";
import { useProfile, useProfilePhoto } from "@ai/m04";
import { SelfPhotoContext } from "@ai/m06";
import { HostShellContext, type HostShell, type RailPayload } from "@ai/m15";
import { openRovix, startTour } from "@ai/m21";

import { readEmail } from "../lib/account";
import { useSignOut } from "./useSignOut";
import { placeOpen, readOpened, readVisited, rememberOpened, rememberVisit, shownWhileFolded } from "../lib/railFold";
import { rememberUse } from "../lib/lastUsed";
import { toggleTheme, useTheme } from "../lib/theme";
import { RoomKeyLink } from "./AiKeyNotice";
import { CommandPalette, type PaletteItem } from "./CommandPalette";
import { isTypingTarget, ShortcutsDialog, useShortcuts } from "./Shortcuts";
import { TopProgress } from "./TopProgress";

export interface FrameNavItem {
  to: string;
  label: string;
  icon: IconName;
  /** Matched as a prefix so child routes keep the parent lit. A shelf (A56) lists every tool it holds. */
  match?: string | string[];
  /** The pages it holds, named under it in the rail while you are in it or its arrow is open (26 and 29 Dec). */
  inside?: { to: string; label: string }[];
}

export interface FrameNavGroup {
  label: string;
  items: FrameNavItem[];
  /** A short group that shows all its links: nothing folds behind "n more". */
  whole?: boolean;
}

/** Cmd on Apple keyboards, Ctrl elsewhere - the hint should be the key you press. */
export const MOD =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "\u2318" : "Ctrl ";

const OPEN_PALETTE = "ai:open-palette";

/** Opens the frame's search from a page (the not-found page's "Search"). */
export function openPalette(): void {
  window.dispatchEvent(new Event(OPEN_PALETTE));
}

/** Screens reached from the account menu rather than the rail: still named in the top bar. */
const OFF_MENU: FrameNavItem[] = [
  { to: "/settings", label: "Settings", icon: "settings" },
  { to: "/help", label: "Help & feedback", icon: "help" },
  { to: "/signin", label: "Switch account", icon: "users" },
  // Pages reached from inside others, named in the top bar and the tab like every other page (round 3).
  { to: "/me", label: "Your contributions", icon: "send" },
  // Reached from Settings; the top bar and the tab named nothing there (21 Dec live run, #118).
  { to: "/voice", label: "Voice", icon: "mic" },
];

function isActive(item: FrameNavItem, pathname: string): boolean {
  if (item.to === "/") return pathname === "/";
  const matches = item.match === undefined ? [] : Array.isArray(item.match) ? item.match : [item.match];
  return pathname === item.to || pathname.startsWith(`${item.to}/`) ||
    matches.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`) || pathname.startsWith(prefix));
}

/** The item a page is under: the most specific match. With the question
    library at /mock/library, the prefix alone lit "Mock interview" too and
    titled the tab after it (2026-10-23). */
function activeItem(items: FrameNavItem[], pathname: string): FrameNavItem | undefined {
  return items
    .filter((item) => isActive(item, pathname))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

/** The name to show: what the student told us (M04's profile), else the session's. */
function useDisplayName(session: Session | null): string | undefined {
  const profile = useProfile(candidateIdOf(session));
  return profile.data?.display_name || session?.name;
}

/**
 * The student's picture from Settings, as a URL, or null (2026-11-17). M04
 * keeps it; the profile's `photo` digest says whether there is one, so a
 * student without one costs no request at all.
 */
function useSelfPhoto(session: Session | null): string | null {
  const candidate = candidateIdOf(session);
  const profile = useProfile(candidate);
  const photo = useProfilePhoto(candidate, profile.data?.photo || null);
  return profile.data?.photo ? (photo.data ?? null) : null;
}

/** The student's picture where there is one; their initials where not. */
function Avatar({
  session,
  name,
  photo,
  className,
}: {
  session: Session;
  name?: string;
  photo: string | null;
  className: string;
}) {
  if (photo) {
    return <img src={photo} alt="" className={`${className} object-cover`} />;
  }
  return (
    <span aria-hidden className={`bg-brand-gradient grid place-items-center font-semibold text-white ${className}`}>
      {initials(session, name)}
    </span>
  );
}

function initials(session: Session, name?: string): string {
  const source = name ?? session.name ?? ROLE_LABEL[session.role];
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function ThemeToggle() {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className="grid h-9 w-9 place-items-center rounded-lg text-ink-soft hover:bg-surface-sunken hover:text-ink"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
    </button>
  );
}

/* The top bar's daily-streak chip is gone (24 Dec audit, A37b, the owner's decision): the habit is the week the
   student chose, shown on Today. */

/** A flame, drawn here: core's icon set has no flame, and one icon is not a release. */
export function Flame({ lit, size = 14 }: { lit: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 2.5c.6 3.1 2.6 4.6 4.1 6.4 1.4 1.7 2.4 3.6 2.4 5.9a6.5 6.5 0 0 1-13 0c0-2.3 1-4 2.4-5.4.3 1.8 1.2 2.9 2.4 3.4-.6-3.6.2-7.3 1.7-10.3Z"
        fill={lit ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={lit ? 0 : 1.8}
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Logo() {
  return (
    <Link to="/" className="flex min-w-0 items-center gap-3">
      <img src="/logo.png" alt="" aria-hidden className="logo-themed h-9 w-auto shrink-0" />
      <span className="rail-label min-w-0">
        <span className="brand-name block truncate text-[1.0625rem] font-semibold tracking-tight text-rail-ink">
          WePrepare<span className="text-brand">.</span>
        </span>
        <span className="block truncate text-xs text-rail-ink-soft">Interview practice</span>
      </span>
    </Link>
  );
}

/**
 * Who is signed in, always visible. A demo switches people mid-flow, and a
 * screen that silently answers as somebody else is the confusion this stops.
 */
function AccountCard() {
  const session = useSession();
  const name = useDisplayName(session);
  const photo = useSelfPhoto(session);
  if (!session) return null;
  const label = name ?? ROLE_LABEL[session.role];
  const email = session.role === "student" ? readEmail() : null;
  return (
    <AvatarMenu label={`Account: ${label}`} inRail>
      <Avatar session={session} name={name} photo={photo} className="h-9 w-9 shrink-0 rounded-full text-xs" />
      <span className="rail-label min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-rail-ink">{label}</span>
        <span className="block truncate text-[0.6875rem] text-rail-ink-soft">{email ?? ROLE_LABEL[session.role]}</span>
      </span>
      <span className="rail-label text-rail-ink-soft">
        <Icon name="chevronDown" size={14} className="rotate-180" />
      </span>
    </AvatarMenu>
  );
}

/**
 * The avatar opens a small menu (24 Dec audit, A57): Settings, Help & feedback, Sign out. There's no pass page yet,
 * so "Your pass" waits for one. Escape or a click outside closes it, and focus goes back to the avatar.
 */
function AvatarMenu({ label, children, inRail = false }: { label: string; children: ReactNode; inRail?: boolean }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const logout = useSignOut();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return undefined;
    box.current?.querySelector<HTMLElement>("a, button")?.focus();
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-surface-sunken";
  return (
    <span className={inRail ? "rail-account relative m-3 block" : "relative ml-1 shrink-0"}>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={label}
        title={label}
        className={
          inRail
            ? "flex w-full items-center gap-3 rounded-xl border border-rail-line bg-rail-hover p-2.5 text-left transition hover:bg-rail-active"
            : "rounded-full ring-2 ring-transparent transition hover:ring-brand-line"
        }
      >
        {children}
      </button>
      {open && (
        <div
          ref={box}
          role="menu"
          aria-label={label}
          className={`enter-menu absolute z-50 rounded-xl border border-line bg-surface p-1 shadow-raised ${
            inRail ? "bottom-full left-0 mb-2 w-56 origin-bottom-left" : "right-0 top-full mt-2 w-56 origin-top-right"
          }`}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              button.current?.focus();
            }
          }}
        >
          <p className="truncate px-3 pt-2 pb-1 text-xs text-ink-faint">{label}</p>
          <Link role="menuitem" to="/settings" className={item}>
            <Icon name="settings" size={15} /> Settings
          </Link>
          <Link role="menuitem" to="/help" state={{ from: location.pathname }} className={item}>
            <Icon name="help" size={15} /> Help &amp; feedback
          </Link>
          <button role="menuitem" type="button" disabled={logout.busy} onClick={logout.leave} className={item}>
            <Icon name="arrowLeft" size={15} /> Sign out
          </button>
          {logout.error && <p role="alert" className="px-3 pb-2 text-xs text-ink-soft">{logout.error}</p>}
        </div>
      )}
    </span>
  );
}

/** The pages a place holds, each a link of its own, one to a line. */
function RailInside({ item, page }: { item: FrameNavItem; page: string | undefined }) {
  if (!item.inside?.length) return null;
  return (
    <div role="group" aria-label={`Inside ${item.label}`} className="rail-inside">
      {item.inside.map((sub) => (
        <Link key={sub.to} to={sub.to} aria-current={sub.to === page ? "page" : undefined} className="rail-sub">
          {sub.label}
        </Link>
      ))}
    </div>
  );
}

function RailLink({ item, active, pill, page }: { item: FrameNavItem; active: boolean; pill: boolean; page: string | undefined }) {
  // A plain Link: NavLink sets aria-current from its own URL match and overrode ours, so a shelf (A56) whose tool
  // was open (Practise on /code) lost its highlight and the sliding marker found nothing.
  return (
    <Link
      to={item.to}
      // One "page" in the rail: with a page inside open, the link inside is it, and its place is only the current one.
      aria-current={active ? (item.inside?.some((sub) => sub.to === page) ? "true" : "page") : undefined}
      title={item.label}
      className={[
        "rail-link group relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm",
        active ? "rail-link-on " : "",
        active
          ? `${pill ? "" : "bg-rail-active "}font-medium text-rail-ink`
          : "text-rail-ink-soft hover:bg-rail-hover hover:text-rail-ink",
      ].join(" ")}
    >
      {/* The highlight is its own element, named for the view transition
          (theme.css `rail-pill`), so on a navigation it slides from the item
          left to the item chosen instead of blinking off and on (2026-10-16).
          The icon and label sit above it. */}
      {active && pill && (
        <span aria-hidden className="rail-pill absolute inset-0 rounded-lg bg-rail-active">
          <span className="bg-brand-gradient absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full" />
        </span>
      )}
      {active && !pill && (
        <span
          aria-hidden
          className="bg-brand-gradient absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full"
        />
      )}
      <Icon
        name={item.icon}
        size={17}
        className={`relative ${active ? "text-rail-ink" : "text-rail-ink-soft group-hover:text-rail-ink"}`}
      />
      <span className="rail-label relative truncate">{item.label}</span>
    </Link>
  );
}

export function Frame({
  groups,
  tabs,
  places,
  focus = false,
  children,
}: {
  groups: FrameNavGroup[];
  /**
   * Every page a person can go to (24 Dec audit, A56): the rail shows a few places and the shelves hold the
   * rest, so the page's name, the tab title and the command palette come from this list. Defaults to the rail.
   */
  places?: FrameNavItem[];
  /** The phone's tab bar: the four places this person goes most, then More. */
  tabs: FrameNavItem[];
  /**
   * A live room (an interview, a viva, a group discussion): no rail and no tab
   * bar, as on a real call. Twenty links beside the question broke the room's
   * own spell (good_and_bads #9, 2026-11-22). The logo stays, as the way home.
   */
  focus?: boolean;
  children: ReactNode;
}) {
  const location = useLocation();
  const session = useSession();

  // What the current module published into the rail, if anything.
  const [rail, setRail] = useState<RailPayload | null>(null);
  const lastKey = useRef("");

  const host = useMemo<HostShell>(
    () => ({
      publish: (next) => {
        // Callers rebuild `sections` every render, so compare by value or the
        // publish turns into a render loop.
        const key = JSON.stringify(next);
        if (key === lastKey.current) return;
        lastKey.current = key;
        setRail(next);
      },
    }),
    [],
  );

  // A published rail belongs to the route that published it. Leaving that
  // section has to clear it, or a company's sections outlive the company page.
  useEffect(() => {
    if (!location.pathname.startsWith("/companies")) {
      lastKey.current = "";
      setRail(null);
    }
  }, [location.pathname]);

  const items = groups.flatMap((g) => g.items);
  // A published link the platform rail already has, or the root, is dropped:
  // M15's global sections ("Home", "Companies") lit Companies twice and added
  // a second "Home" that meant Today here (2026-10-13). Its own pages stay.
  const platformPaths = new Set(["/", ...items.flatMap((item) => [item.to, ...(item.inside ?? []).map((sub) => sub.to)])]);
  const sections = (rail?.sections ?? []).filter((section) => !platformPaths.has(section.to));
  const current = activeItem(items, location.pathname) ?? activeItem(OFF_MENU, location.pathname);
  // The page itself, which may live on a shelf: it names the top bar and the tab, and is "last used" (A56).
  const everywhere = places ?? items;
  const page = activeItem(everywhere, location.pathname) ?? current;
  useEffect(() => {
    if (page?.to && page.to !== "/") rememberUse(page.to, candidateIdOf(session));
  }, [page?.to, session]);

  // #22: the rail folds what this student has not opened yet (lib/railFold.ts).
  const [visited, setVisited] = useState<Set<string>>(readVisited);
  const [opened, setOpened] = useState<Set<string>>(readOpened);
  useEffect(() => {
    if (current?.to) setVisited(rememberVisit(current.to));
  }, [current?.to]);
  // Which places list their pages. An arrow's choice lasts until you move to another place.
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  useEffect(() => setChoices({}), [current?.to]);
  const toggleGroup = useCallback((label: string) => {
    setOpened((was) => {
      const next = new Set(was);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      rememberOpened(next);
      return next;
    });
  }, []);
  const displayName = useDisplayName(session);
  const selfPhoto = useSelfPhoto(session);

  // The tab says where you are (2026-10-16). Every page was "AI Interviewer"
  // in the tab strip, in Back's history menu, and in what a screen reader
  // announces on a navigation. A company page publishes its company's name.
  const where = rail?.context?.title ?? page?.label;
  useEffect(() => {
    document.title = where ? `${where} · WePrepare` : "WePrepare";
  }, [where]);

  // Cmd+K / Ctrl+K anywhere; "/" when not already typing. Not in a focus screen (24 Dec audit, A24): the room
  // removes its distractions and their shortcuts, so "/" typed into an answer can't open a menu over it.
  const [palette, setPalette] = useState(false);
  useEffect(() => {
    if (focus) return undefined;
    const onKey = (event: KeyboardEvent) => {
      const typing = isTypingTarget(event.target);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette((open) => !open);
      } else if (event.key === "/" && !typing) {
        event.preventDefault();
        setPalette(true);
      }
    };
    const onOpen = () => setPalette(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE, onOpen);
    };
  }, [focus]);

  const navigate = useNavigate();
  const [shortcuts, setShortcuts] = useState(false);
  const openShortcuts = useCallback(() => setShortcuts(true), []);
  // The keyboard shortcuts (go to a page, open the list) stay off in a focus screen too (A24).
  useShortcuts(openShortcuts, !focus && !palette && !shortcuts);
  // The rail folds to icons only; the choice is remembered.
  const [folded, setFolded] = useState(() => {
    try { return localStorage.getItem("ai:rail-folded") === "1"; } catch { return false; }
  });
  const toggleFolded = useCallback(() => {
    setFolded((was) => {
      try { localStorage.setItem("ai:rail-folded", was ? "0" : "1"); } catch { /* private mode */ }
      return !was;
    });
  }, []);
  // The sliding marker: one element that glides to the active item.
  const navRef = useRef<HTMLElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const placeMarker = useCallback(() => {
    const nav = navRef.current;
    const marker = markerRef.current;
    if (!nav || !marker) return null;
    const link = nav.querySelector<HTMLElement>("a.rail-link-on");
    if (!link) { marker.style.opacity = "0"; return null; }
    marker.style.opacity = "1";
    marker.style.height = `${link.offsetHeight}px`;
    marker.style.transform = `translateY(${link.offsetTop}px)`;
    if (!marker.hasAttribute("data-ready")) requestAnimationFrame(() => marker.setAttribute("data-ready", ""));
    return link;
  }, []);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const place = placeMarker();
    if (!nav || !place) return;
    const link = nav.querySelector<HTMLElement>('.rail-sub[aria-current="page"]') ?? place;
    // The page you are on stays in sight. Once the rail outgrew the window it
    // scrolled, and "Resume" sat out of view above the account card (21 Dec
    // live run, #46). Only the rail scrolls; "nearest" leaves it alone when
    // the link is already shown.
    const top = link.offsetTop;
    const bottom = top + link.offsetHeight;
    if (top < nav.scrollTop) nav.scrollTop = top - 8;
    else if (bottom > nav.scrollTop + nav.clientHeight) nav.scrollTop = bottom - nav.clientHeight + 8;
  }, [current?.to, page?.to, folded, opened, visited, choices, rail, focus, placeMarker]);
  // The groups change height without a navigation too: a folded rail opened by the pointer, a window made shorter.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(() => placeMarker());
    nav.querySelectorAll(".rail-group").forEach((group) => watch.observe(group));
    return () => watch.disconnect();
  }, [groups, focus, placeMarker]);
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [location.pathname]);

  // Focus follows the student (24 Dec audit, A67): on a page change, the new page's title takes the focus, so a
  // keyboard or screen-reader user starts at the top of what they opened, not on <body>. Not on the first load.
  // Keyed on the last path, not a "first run" flag: StrictMode runs effects twice on load, and a flag let the
  // second run take the focus on the very first page (the skip link stopped being the first Tab stop).
  const lastPath = useRef(location.pathname);
  useEffect(() => {
    if (lastPath.current === location.pathname) return undefined;
    lastPath.current = location.pathname;
    // After the page has rendered its heading (modules mount a moment after the route changes).
    const t = window.setTimeout(() => {
      const heading = document.querySelector<HTMLElement>("main h1");
      if (!heading || heading.contains(document.activeElement)) return;
      if (document.activeElement && document.activeElement !== document.body && document.querySelector("main")?.contains(document.activeElement)) return;
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }, 120);
    return () => window.clearTimeout(t);
  }, [location.pathname]);


  const paletteItems: PaletteItem[] = [
    // Every place, not only the rail's: Ctrl+K still reaches every screen (A56).
    ...everywhere.map((item) => ({
      id: `go:${item.to}`,
      group: "Go to",
      label: item.label,
      icon: item.icon,
      run: () => navigate(item.to),
    })),
    // The current section's own pages — what M15 publishes to the rail, here
    // too (2026-10-16). M15 kept a palette of its own inside the shell for
    // them, and Ctrl+K on a company page opened both, one over the other; it
    // stands down when hosted now, and nothing it offered is lost.
    ...sections
      .filter((section) => !section.disabledReason)
      .map((section) => ({
        id: `section:${section.to}`,
        group: rail?.context?.title ? `Go to · ${rail.context.title}` : "This section",
        label: section.label,
        icon: "building" as const,
        run: () => navigate(section.to),
      })),
    {
      id: "do:mock",
      group: "Actions",
      label: "Start a mock interview",
      icon: "mic",
      keywords: "practise practice interview new",
      run: () => navigate("/mock"),
    },
    {
      id: "do:resume",
      group: "Actions",
      label: "Upload a resume",
      icon: "document",
      keywords: "cv add",
      run: () => navigate("/resume"),
    },
    {
      id: "do:library",
      group: "Actions",
      label: "Open your resume library",
      icon: "layers",
      keywords: "achievements certifications projects skills saved build new resume",
      run: () => navigate("/resume/library"),
    },
    {
      id: "do:voice",
      group: "Actions",
      label: "Hear your interviewers",
      icon: "mic",
      keywords: "voice sound audio speaker check test listen speech",
      run: () => navigate("/voice"),
    },
    {
      id: "do:jd",
      group: "Actions",
      label: "Paste a job description",
      icon: "listChecks",
      keywords: "jd posting drive role",
      run: () => navigate("/jd"),
    },
    {
      id: "go:settings",
      group: "Go to",
      label: "Settings",
      icon: "settings",
      keywords: "profile name goal reminder consent export delete data privacy",
      run: () => navigate("/settings"),
    },
    {
      id: "go:help",
      group: "Go to",
      label: "Help & feedback",
      icon: "help",
      keywords: "support report bug problem question faq",
      run: () => navigate("/help", { state: { from: location.pathname } }),
    },
    {
      id: "do:tour",
      group: "Actions",
      label: "Take the tour",
      icon: "compass",
      keywords: "tutorial walkthrough guide help rovix onboarding show around",
      run: () => startTour("start"),
    },
    {
      id: "do:rovix",
      group: "Actions",
      label: "Open Rovix's news",
      icon: "sparkles",
      keywords: "notifications news inbox updates rovix",
      run: () => openRovix("news"),
    },
    {
      id: "do:shortcuts",
      group: "Actions",
      label: "Keyboard shortcuts",
      icon: "keyboard",
      keywords: "keys hotkeys",
      run: openShortcuts,
    },
    {
      id: "do:theme",
      group: "Actions",
      label: "Toggle light / dark",
      icon: "sun",
      keywords: "theme dark light mode appearance",
      run: toggleTheme,
    },
    {
      id: "do:switch",
      group: "Actions",
      label: "Sign in with another account",
      icon: "users",
      keywords: "switch person sign in account login role",
      run: () => navigate("/signin", { state: { from: location.pathname } }),
    },
  ];

  return (
    <HostShellContext.Provider value={host}>
      {/* A67: the first stop on every page, shown when it has the focus. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink focus:shadow-raised"
      >
        Skip to content
      </a>
      <TopProgress />
      <div
        className={focus ? "min-h-(--under-bug-bar) [--shell-room-top:calc(3.5rem+1px+var(--bug-bar))]" : "min-h-(--under-bug-bar) lg:grid"}
        style={focus ? undefined : { gridTemplateColumns: `${folded ? "4.5rem" : "16rem"} minmax(0,1fr)`, transition: "grid-template-columns 250ms cubic-bezier(.2,.8,.2,1)" }}
      >
        {/* ---------- rail ---------- */}
        {!focus && (
        <aside
          data-folded={folded ? "" : undefined}
          className="rail-shell sticky top-(--bug-bar) hidden h-(--under-bug-bar) flex-col border-r border-rail-line bg-rail lg:flex"
        >
          <div className="rail-top flex items-center justify-between gap-2 px-4 pt-5 pb-4">
            <Logo />
            <button
              type="button"
              onClick={toggleFolded}
              aria-label={folded ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!folded}
              className="rail-toggle grid h-7 w-7 shrink-0 place-items-center rounded-full"
            >
              <Icon name="chevronRight" size={14} className={folded ? "" : "rotate-180"} />
            </button>
          </div>

          {/* `data-tour`: where Rovix's tour points (M21). Named here rather
              than found by class, so restyling the frame never loses a step. */}
          <nav ref={navRef} aria-label="Platform" data-tour="rail" className="relative flex-1 space-y-5 overflow-y-auto px-3 pt-2 pb-4">
            <span ref={markerRef} aria-hidden className="rail-marker" />
            {groups.map((group) => {
              // #22: a labelled group shows its first two links, what this
              // student has opened, and where they are; the rest fold.
              const fold = group.label && !group.whole ? shownWhileFolded(group.items, visited, current?.to) : null;
              const open = !fold || fold.folded === 0 || opened.has(group.label);
              const items = open ? group.items : fold.shown;
              return (
                <div key={group.label || "main"} className="rail-group">
                  {group.label && (
                    <p className="rail-group-label px-3 pb-1.5 text-[0.6875rem] font-medium tracking-wide text-rail-ink-soft uppercase">
                      {group.label}
                    </p>
                  )}
                  <div className="rail-items space-y-0.5">
                    {items.map((item) => {
                      const listed = placeOpen(item.to, current?.to, choices);
                      return (
                        <div key={item.to}>
                          <div className="flex items-center gap-1">
                            <div className="min-w-0 flex-1">
                              <RailLink
                                item={item}
                                active={item.to === current?.to}
                                pill={item.to === current?.to}
                                page={page?.to}
                              />
                            </div>
                            {!!item.inside?.length && (
                              <button
                                type="button"
                                aria-expanded={listed}
                                aria-label={`${listed ? "Hide" : "Show"} pages in ${item.label}`}
                                onClick={() => setChoices((was) => ({ ...was, [item.to]: !listed }))}
                                className="rail-chevron relative grid h-8 w-8 shrink-0 place-items-center rounded-lg text-rail-ink-soft hover:bg-rail-hover hover:text-rail-ink"
                              >
                                <Icon name="chevronRight" size={13} className={listed ? "rotate-90" : ""} />
                              </button>
                            )}
                          </div>
                          {listed && <RailInside item={item} page={page?.to} />}
                        </div>
                      );
                    })}
                    {fold && fold.folded > 0 && (
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => toggleGroup(group.label)}
                        className="rail-more flex h-8 w-full items-center gap-2 rounded-lg px-3 text-left text-xs text-rail-ink-soft hover:bg-rail-hover hover:text-rail-ink"
                      >
                        {open ? "Fewer" : `${fold.folded} more`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* ---------- what the current section published ---------- */}
            {(rail?.context || sections.length > 0) && (
              <div className="rail-extra border-t border-rail-line pt-4">
                {rail?.context && (
                  <div className="px-3">
                    <p className="truncate text-sm font-semibold text-rail-ink">{rail.context.title}</p>
                    {rail.context.sub && (
                      <p className="mt-0.5 truncate text-xs text-rail-ink-soft">
                        {rail.context.sub}
                      </p>
                    )}
                  </div>
                )}
                {sections.length > 0 && (
                  <div className="mt-2 space-y-0.5">
                    {sections.map((item) =>
                      item.disabledReason ? (
                        <span
                          key={item.to}
                          aria-disabled="true"
                          title={item.disabledReason}
                          className="flex h-8 cursor-not-allowed items-center gap-2 rounded-lg px-3 text-sm text-rail-ink-soft/45"
                        >
                          <span className="flex-1 truncate">{item.label}</span>
                          <span aria-hidden className="text-[10px]">
                            —
                          </span>
                        </span>
                      ) : (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end
                          className={({ isActive: on }) =>
                            [
                              "flex h-8 items-center gap-2 rounded-lg px-3 text-sm",
                              on
                                ? "bg-rail-active text-rail-ink"
                                : "text-rail-ink-soft hover:bg-rail-hover hover:text-rail-ink",
                            ].join(" ")
                          }
                        >
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.badge !== undefined && (
                            <span className="text-xs tabular-nums opacity-70" data-numeric>
                              {item.badge}
                            </span>
                          )}
                        </NavLink>
                      ),
                    )}
                  </div>
                )}
              </div>
            )}
          </nav>

          <AccountCard />
        </aside>
        )}

        {/* ---------- content ---------- */}
        <div className="flex min-w-0 flex-col">
          <header className="sticky top-(--bug-bar) z-30 border-b border-line/70 bg-canvas">
            <div className="flex h-14 items-center gap-3 px-4 md:px-8">
              <Link to="/" className={`flex items-center gap-2 ${focus ? "" : "lg:hidden"}`} aria-label="Home">
                <span className="bg-brand-gradient grid h-8 w-8 place-items-center rounded-lg text-white">
                  <Icon name="sparkles" size={16} />
                </span>
              </Link>
              {/* The page itself, which may live on a shelf (A56): "Live coding", not "Practise". */}
              {page && (
                <div className="flex min-w-0 items-center gap-2 text-sm">
                  <Icon name={page.icon} size={16} className="shrink-0 text-ink-faint" />
                  <span className="truncate font-medium text-ink">{page.label}</span>
                </div>
              )}
              {focus && candidateIdOf(session) && <RoomKeyLink candidate={candidateIdOf(session)} />}
              {/* A24: a focus screen keeps only what the interview needs; search, colours, the theme switch and
                  the way to Settings wait until it's over (the student's theme itself is kept). */}
              {!focus && (
              <button
                type="button"
                data-tour="search"
                onClick={() => setPalette(true)}
                className="ml-auto hidden h-9 w-72 items-center gap-2.5 rounded-lg border border-line bg-surface px-3 text-sm text-ink-faint hover:border-line-strong hover:text-ink-soft md:flex"
              >
                <Icon name="search" size={15} />
                <span className="flex-1 text-left">Search or jump to...</span>
                <span className="kbd">{MOD}K</span>
              </button>
              )}
              {!focus && (
              <div className="ml-auto flex items-center gap-1.5 md:ml-2">
                <button
                  type="button"
                  onClick={() => setPalette(true)}
                  aria-label="Search"
                  className="grid h-9 w-9 place-items-center rounded-lg text-ink-soft hover:bg-surface-sunken md:hidden"
                >
                  <Icon name="search" size={17} />
                </button>
                <span data-tour="corner" className="flex items-center gap-1.5">
                  {/* A57 (24 Dec audit): the top bar is search, theme and you. The colour picker lives in
                      Settings > Appearance, where it always was too. */}
                  <ThemeToggle />
                </span>
                {/* Top-right, on every width (2026-11-17): the student's
                    picture once they add one in Settings, their initials
                    until then. It opens Settings, where the picture is set. */}
                {session && (
                  <AvatarMenu label={`Signed in as ${displayName ?? ROLE_LABEL[session.role]}`}>
                    <Avatar
                      session={session}
                      name={displayName}
                      photo={selfPhoto}
                      className="h-8 w-8 shrink-0 rounded-full text-[0.6875rem]"
                    />
                  </AvatarMenu>
                )}
              </div>
              )}
            </div>
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            data-focus={focus ? "" : undefined}
            key={location.pathname}
            // `vt-page`: what a navigation cross-fades (theme.css, main.tsx).
            className="page-in vt-page min-w-0 flex-1 px-4 pt-6 pb-28 sm:px-5 md:px-10 md:pt-10 lg:pb-10 xl:px-14"
          >
            {/* Wide, but not edge-to-edge on an ultrawide - past about 1500px a
                row of cards stops being scannable in one sweep. */}
            <div className="mx-auto w-full max-w-[92rem]">
              {/* The picture for the module screens that show the student —
                  M06's tile when the camera is off. */}
              <SelfPhotoContext.Provider value={selfPhoto}>{children}</SelfPhotoContext.Provider>
            </div>
          </main>
        </div>
      </div>
      {/* ---------- phone: a tab bar in thumb reach ---------- */}
      {!focus && (
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
          {tabs.map((tab) => {
            const on = isActive(tab, location.pathname);
            return (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={on ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium ${
                  on ? "text-brand" : "text-ink-faint"
                }`}
              >
                <Icon name={tab.icon} size={20} />
                {tab.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMore(true)}
            aria-expanded={more}
            className={`flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium ${
              more ? "text-brand" : "text-ink-faint"
            }`}
          >
            <Icon name="menu" size={20} />
            More
          </button>
        </div>
      </nav>
      )}
      {more && (
        <div className="scrim-in fixed inset-0 z-50 bg-black/50 lg:hidden" onClick={() => setMore(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Everything else"
            className="drawer-up absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" aria-hidden />
            {groups.map((group) => (
              <div key={group.label || "main"} className="mb-3">
                {group.label && (
                  <p className="px-2 pb-1 text-[0.6875rem] font-medium tracking-wide text-ink-faint uppercase">{group.label}</p>
                )}
                {group.items.map((item) => (
                  <div key={item.to}>
                    <Link
                      to={item.to}
                      className={`flex h-11 items-center gap-3 rounded-lg px-2 text-sm ${
                        item.to === current?.to ? "bg-brand-soft text-brand" : "text-ink"
                      }`}
                    >
                      <Icon name={item.icon} size={17} />
                      {item.label}
                    </Link>
                    {item.inside && (
                      <div role="group" aria-label={`Inside ${item.label}`} className="mb-1 grid grid-cols-2 gap-x-2 pl-[2.3125rem]">
                        {item.inside.map((sub) => (
                          <Link
                            key={sub.to}
                            to={sub.to}
                            aria-current={sub.to === page?.to ? "page" : undefined}
                            className={`flex min-h-10 items-center text-sm ${sub.to === page?.to ? "font-medium text-brand" : "text-ink-soft"}`}
                          >
                            {sub.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-line pt-3">
              <Link to="/settings" className="flex h-11 items-center gap-2 rounded-lg px-2 text-sm text-ink">
                <Icon name="settings" size={17} /> Settings
              </Link>
              <Link to="/help" state={{ from: location.pathname }} className="flex h-11 items-center gap-2 rounded-lg px-2 text-sm text-ink">
                <Icon name="help" size={17} /> Help
              </Link>
            </div>
          </div>
        </div>
      )}
      <CommandPalette open={palette} onClose={() => setPalette(false)} items={paletteItems} />
      <ShortcutsDialog open={shortcuts} onClose={() => setShortcuts(false)} />
    </HostShellContext.Provider>
  );
}
