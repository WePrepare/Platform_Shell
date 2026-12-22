/**
 * The page a visitor meets before signing in: the product first, the form
 * beside it. The conversation card on the right answers back — pick a question
 * and the panel's next move, and the note it leaves you, change with it — so
 * the page shows what a session feels like instead of describing it.
 *
 * The form is SignIn's own (`signInBlock`), unchanged: this file only gives it
 * a place to live.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Icon } from "@ai/core";

import { toggleTheme, useTheme } from "../lib/theme";

/*
  The app holds still (round 4, 2026-12-10; the user: "I don't want transitions in the application"). This
  page already had a still version for people who ask their system for reduced motion: everything in place
  at once, numbers at their value, answers written out, no sample changing by itself. Everyone gets it now.
*/
function prefersReducedMotion() {
  return true;
}

/** True once the element has scrolled into view (and stays true). Reduced motion: true at once. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(prefersReducedMotion);
  useEffect(() => {
    if (seen) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) {
        setSeen(true);
        io.disconnect();
      }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

/** Characters typed so far; restarts whenever `text` changes. Idle until `run`. */
function useTyped(text: string, run: boolean, ms = 22) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (!run) return;
    const id = window.setInterval(() => {
      setN((c) => {
        if (c >= text.length) {
          window.clearInterval(id);
          return c;
        }
        return c + 1;
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [text, run, ms]);
  return n;
}

const CARD_LIFT =
  "rounded-[20px] p-8 transition duration-300 motion-safe:hover:-translate-y-1 hover:shadow-[0_16px_40px_rgba(22,59,39,0.10)]";

/** A number that counts up once, the first time it scrolls into view. */
function CountUp({ to }: { to: number }) {
  const reduced = prefersReducedMotion();
  const [ref, seen] = useInView<HTMLSpanElement>();
  const [n, setN] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!seen || reduced) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1100);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seen, reduced, to]);
  return (
    <span ref={ref} className="inline-block min-w-[2ch] tabular-nums" aria-label={String(to)}>
      {n}
    </span>
  );
}

const PANEL = [
  { t: "MR", c: "var(--color-mint)", n: "Meera", r: "Campus recruiter, opens the conversation" },
  { t: "AN", c: "var(--color-lilac)", n: "Ananya", r: "Software engineer, explores your approach" },
  { t: "AR", c: "var(--color-sand)", n: "Arjun", r: "Bar raiser, tests the trade-offs" },
];

/** The panel arrives one member at a time, then the turn passes down the list. */
function PanelList() {
  const reduced = prefersReducedMotion();
  const [ref, seen] = useInView<HTMLUListElement>();
  const [active, setActive] = useState(-1);
  useEffect(() => {
    if (!seen || reduced) return;
    let k = 0;
    const start = window.setTimeout(() => setActive(0), 900);
    const id = window.setInterval(() => {
      k = (k + 1) % PANEL.length;
      setActive(k);
    }, 2400);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, [seen, reduced]);

  return (
    <ul ref={ref} className="mt-6 flex flex-col gap-3 rounded-xl bg-surface p-4 text-xs">
      {PANEL.map((m, k) => (
        <li
          key={m.n}
          className={`flex items-center gap-3 transition duration-500 ${
            seen ? "opacity-100" : "motion-safe:translate-y-3 motion-safe:opacity-0"
          }`}
          style={{ transitionDelay: seen ? `${k * 180}ms` : "0ms" }}
        >
          <span
            className={`relative grid size-8 place-items-center rounded-full text-[0.6875rem] transition-shadow duration-300 ${
              active === k ? "shadow-[0_0_0_2px_white,0_0_0_4px_var(--color-pine)]" : ""
            }`}
            style={{ background: m.c }}
          >
            {m.t}
            {active === k && (
              <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-pine motion-safe:animate-pulse" />
            )}
          </span>
          <span>
            <span className="flex items-center gap-2 font-semibold">
              {m.n}
              {active === k && <span className="text-[0.625rem] font-medium text-brand">speaking</span>}
            </span>
            <span className="text-ink-faint">{m.r}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const PEOPLE = ["Kavya, assertive", "Neel, quiet", "Rohan, off-topic", "Sana, supportive"];
const TURNS = [
  { p: 0, line: "Students already use AI every day. Banning it only tests who hides it best." },
  { p: 1, line: "Maybe it depends on what the assessment is meant to measure." },
  { p: 2, line: "Random thought: has anyone tried the new canteen menu?" },
  { p: 0, line: "Let's bring it back. Should AI tools be allowed in assessments at all?" },
  { p: 3, line: "Building on your point about fairness, could we separate learning from evaluation?" },
];

/** The group discussion plays: each participant lights up and types their line. */
function GroupDiscussionCard() {
  const reduced = prefersReducedMotion();
  const [ref, seen] = useInView<HTMLDivElement>();
  const [turn, setTurn] = useState(reduced ? TURNS.length - 1 : 0);
  const t = TURNS[turn]!;
  const typed = useTyped(t.line, seen && !reduced);
  const n = reduced ? t.line.length : typed;

  useEffect(() => {
    if (reduced || !seen || n < t.line.length) return;
    const id = window.setTimeout(() => setTurn((c) => (c + 1) % TURNS.length), 1800);
    return () => window.clearTimeout(id);
  }, [reduced, seen, n, t.line.length]);

  return (
    <div ref={ref} className="mt-6 rounded-xl bg-surface p-4">
      <p className="text-[0.8125rem] font-semibold leading-snug">Should AI tools be allowed in campus assessments?</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {PEOPLE.map((p, k) => (
          <span
            key={p}
            className={`rounded-full border px-2.5 py-1 text-[0.6875rem] font-medium transition-colors duration-300 ${
              t.p === k && seen
                ? "border-pine bg-pine text-white"
                : "border-line text-brand hover:bg-brand-soft"
            }`}
          >
            {p}
          </span>
        ))}
      </div>
      <p className="mt-3 min-h-[3.25rem] text-xs leading-relaxed text-ink-faint" aria-live="off">
        <span className="text-ink">{PEOPLE[t.p]!.split(",")[0]}: </span>“{t.line.slice(0, n)}
        {seen && n < t.line.length && (
          <span aria-hidden className="ml-px inline-block h-[1em] w-px translate-y-[2px] bg-pine motion-safe:animate-pulse" />
        )}
        <span className="opacity-0">{t.line.slice(n)}</span>”
      </p>
    </div>
  );
}

const SAMPLES = [
  {
    ask: "Tell us about a project you built.",
    answer: ["I added Redis caching to our placement portal. API response time fell from ", "800 ms to 200 ms."],
    handover: "Meera hands over to Vikram to dig deeper",
    who: { initials: "VK", name: "Vikram", role: "Staff engineer, follows your answer", tone: "var(--color-sand)" },
    followup: "You mentioned 800 ms to 200 ms. How did you measure that, and what happened when cached data went stale?",
    good: "A clear result. Missing: how you measured it, and the freshness trade-off.",
    next: "explain p95 latency, load testing and cache invalidation. Keep what you measured apart from what you assumed.",
    queue: "Added to your practice queue: defend a project metric",
  },
  {
    ask: "When would you use a hash map?",
    answer: ["I'd reach for one when I need ", "constant-time lookups", " by key, like counting word frequencies."],
    handover: "Meera hands over to Ananya to explore your approach",
    who: { initials: "AN", name: "Ananya", role: "Software engineer, explores your approach", tone: "var(--color-lilac)" },
    followup: "Lookups are constant on average. What happens when many keys collide, and how would you size the table?",
    good: "The right use case. Missing: worst-case behaviour and resizing.",
    next: "explain collisions, load factor, and when a sorted structure is the better choice.",
    queue: "Added to your practice queue: explain complexity trade-offs",
  },
  {
    ask: "Tell us about a team disagreement.",
    answer: ["Two of us disagreed on the API design, so I proposed we ", "prototype both", " and compare them on Friday."],
    handover: "Meera hands over to Arjun to test the trade-offs",
    who: { initials: "AR", name: "Arjun", role: "Bar raiser, tests the trade-offs", tone: "var(--color-sand)" },
    followup: "Prototyping is a fair call. What if your teammate still disagreed after seeing the results?",
    good: "You took the initiative. Missing: what you did when it still didn't resolve.",
    next: "describe the outcome, what you'd change, and how you kept the working relationship.",
    queue: "Added to your practice queue: close a disagreement",
  },
];

/**
 * The "You" answer, typed out as if live. The untyped rest stays in the layout
 * but invisible, so the card never changes height while it types. Reduced
 * motion shows the whole answer at once.
 */
function TypedAnswer({ parts }: { parts: readonly string[] }) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const reduced = prefersReducedMotion();
  const [n, setN] = useState(reduced ? total : 0);

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      setN((c) => {
        if (c >= total) {
          window.clearInterval(id);
          return c;
        }
        return c + 1;
      });
    }, 28);
    return () => window.clearInterval(id);
  }, [total, reduced]);

  let start = 0;
  const nodes = parts.map((p, k) => {
    const shown = p.slice(0, Math.max(0, Math.min(n - start, p.length)));
    const hidden = p.slice(shown.length);
    const typing = n < total && n >= start && n < start + p.length;
    start += p.length;
    return (
      <span key={k} className={k === 1 ? "font-semibold text-mint" : undefined}>
        {shown}
        {typing && (
          <span aria-hidden className="ml-px inline-block h-[1em] w-px translate-y-[2px] bg-mint motion-safe:animate-pulse" />
        )}
        <span className="opacity-0">{hidden}</span>
      </span>
    );
  });

  return (
    <p className="mt-1.5 text-[0.8125rem] leading-relaxed" aria-label={`“${parts.join("")}”`}>
      <span aria-hidden>“{nodes}”</span>
    </p>
  );
}

/**
 * The hero visual on wide screens: a rendered loop of the panel (Blender,
 * 2026-12-09) with a button that swaps in the live sample card, so nothing
 * interactive is lost. On phones, and once opened, the live card is what shows.
 * The video's background is the page colour and it multiplies in, so its edges never show; reduced
 * motion gets the still frame.
 */
function useWide() {
  const q = "(min-width: 1024px)";
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

function HeroVisual() {
  const [live, setLive] = useState(false);
  const still = prefersReducedMotion();
  // Not rendered at all below lg, so phones never fetch the video or poster.
  // Nor in dark (2026-12-10): the loop is filmed on white, and `multiply` only
  // hides that on a light page; on the night page it was a white box. Dark has
  // its own hero: the same scene drawn live in the dark greens, tilted like the
  // loop, floating, and stepping through the questions by itself.
  const dark = useTheme() === "dark";
  const wide = useWide();
  if (!wide) return <ConversationCard />;
  if (dark) {
    return (
      <div className="landing-stage">
        <div className="landing-float">
          <div className="landing-tilt">
            <ConversationCard auto />
          </div>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className={live ? "hidden" : "relative"}>
        <div
          aria-hidden
          style={{ mixBlendMode: "multiply" }}
        >
          {still ? (
            <img src="/media/hero-poster.jpg" alt="" width={800} height={1000} className="block h-auto w-full" />
          ) : (
            <video
              className="block h-auto w-full"
              src="/media/hero-loop.mp4"
              poster="/media/hero-poster.jpg"
              width={800}
              height={1000}
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
            />
          )}
        </div>
        <button
          type="button"
          onClick={() => setLive(true)}
          className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-pine px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(23,107,85,0.28)] hover:bg-pine-lift"
        >
          Try a sample interview
        </button>
      </div>
      <div className={live ? "block" : "hidden"}>
        <ConversationCard />
        {live && (
          <button
            type="button"
            onClick={() => setLive(false)}
            className="mt-3 text-xs font-medium text-ink-faint underline-offset-2 hover:underline"
          >
            Back to the preview
          </button>
        )}
      </div>
    </>
  );
}

/** `auto` steps through the questions every few seconds until the visitor points at the card. */
function ConversationCard({ auto = false }: { auto?: boolean }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const s = SAMPLES[i]!;
  useEffect(() => {
    if (!auto || paused || prefersReducedMotion()) return;
    const timer = window.setInterval(() => setI((k) => (k + 1) % SAMPLES.length), 7000);
    return () => window.clearInterval(timer);
  }, [auto, paused]);
  return (
    <section
      aria-label="A sample interview"
      onPointerEnter={() => auto && setPaused(true)}
      onPointerLeave={() => auto && setPaused(false)}
      className={`rounded-[20px] bg-deep text-white ${auto ? "p-5" : "p-6"} shadow-[0_16px_48px_rgba(22,59,39,0.12)]`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-semibold">
          <span aria-hidden className="size-1.5 rounded-full bg-mint motion-safe:animate-pulse" />A panel that listens
        </p>
        <span className="rounded-full border border-deep-edge bg-deep-raised px-2.5 py-1 text-[0.6875rem] font-medium text-mint">
          Try it
        </span>
      </div>

      <div role="radiogroup" aria-label="Pick a question" className={`flex flex-col gap-2 ${auto ? "mt-4" : "mt-5"}`}>
        {SAMPLES.map((q, k) => {
          const on = k === i;
          return (
            <button
              key={q.ask}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setI(k)}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs leading-snug ${
                on
                  ? "border-mint bg-mint font-semibold text-night"
                  : "border-deep-edge bg-deep-raised font-normal text-sage hover:border-sage"
              }`}
            >
              <span
                aria-hidden
                className={`grid size-3.5 shrink-0 place-items-center rounded-full border ${on ? "border-pine bg-pine" : "border-sage"}`}
              >
                {on && <span className="size-1 rounded-full bg-mint" />}
              </span>
              {q.ask}
            </button>
          );
        })}
      </div>

      {/* Keyed on the question so the reply arrives when it changes. */}
      <div key={i} className={`landing-swap flex flex-col ${auto ? "mt-4 gap-3" : "mt-5 gap-4"}`}>
        <div className="rounded-xl bg-deep-raised px-3.5 py-3">
          <p className="text-[0.6875rem] font-semibold text-sage">You</p>
          <TypedAnswer key={i} parts={s.answer} />
        </div>

        <div>
          <p className="text-[0.6875rem] text-mint">{s.handover}</p>
          <div className="mt-2.5 flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-8 place-items-center rounded-full text-[0.6875rem] font-semibold text-night"
              style={{ background: s.who.tone }}
            >
              {s.who.initials}
            </span>
            <div>
              <p className="text-xs font-semibold">{s.who.name}</p>
              <p className="text-[0.6875rem] text-sage">{s.who.role}</p>
            </div>
          </div>
          <p className={`mt-3 leading-snug ${auto ? "text-base" : "text-[1.1875rem]"}`}>“{s.followup}”</p>
        </div>

        <div className="rounded-xl bg-canvas p-4 text-ink">
          <p className="text-xs font-semibold text-brand">Your note afterwards</p>
          <p className="mt-2 text-xs leading-relaxed">{s.good}</p>
          {!auto && (
            <>
              <p className="mt-2 text-xs leading-relaxed text-ink-faint">
                <span className="text-ink">Try next:</span> {s.next}
              </p>
              <p className="mt-3 text-[0.6875rem] font-semibold text-brand">{s.queue}</p>
            </>
          )}
        </div>
      </div>
      {!auto && (
        <p className="mt-4 text-[0.6875rem] leading-snug text-sage">
          An example. In your session, the next question comes from your answer.
        </p>
      )}
    </section>
  );
}

const STAGES = [
  { title: "A plan before the first question", body: "Your topic, your time and an optional job description or resume set how the minutes are split." },
  { title: "Your answer sets the route", body: "The panel picks up your exact words, probes the gaps and hands over to the right interviewer." },
  { title: "Notes on every answer", body: "Every question in an interview, and every contribution in a discussion, comes back with what held and what didn't." },
  { title: "A next step, not just a score", body: "Weak spots become short drills. Work on one small thing, then try the room again." },
];

/** Fades and rises into place the first time it scrolls into view. */
function Reveal({
  children,
  delay = 0,
  as: Tag = "div",
}: {
  children: ReactNode;
  delay?: number;
  as?: "div" | "span";
}) {
  const [ref, seen] = useInView<HTMLDivElement & HTMLSpanElement>();
  return (
    <Tag
      ref={ref}
      className={`block transition duration-700 ease-out ${
        seen ? "translate-y-0 opacity-100" : "motion-safe:translate-y-4 motion-safe:opacity-0"
      }`}
      style={{ transitionDelay: seen ? `${delay}ms` : "0ms" }}
    >
      {children}
    </Tag>
  );
}

/** "How a session runs": the lines draw across in order, then the steps take turns. */
function HowSection() {
  const reduced = prefersReducedMotion();
  const [ref, seen] = useInView<HTMLOListElement>();
  const [active, setActive] = useState(-1);
  useEffect(() => {
    if (!seen || reduced) return;
    let id = 0;
    const start = window.setTimeout(() => {
      let k = 0;
      setActive(0);
      id = window.setInterval(() => {
        k = (k + 1) % STAGES.length;
        setActive(k);
      }, 2600);
    }, STAGES.length * 450 + 800);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, [seen, reduced]);

  return (
    <section id="how" className="relative overflow-hidden bg-deep text-white">
      <div aria-hidden className="landing-grid-dark pointer-events-none absolute inset-0" />
      <div className="relative mx-auto max-w-[1280px] px-5 py-16 md:px-10 lg:py-20">
        <h2 className="max-w-[36rem] text-[2rem] font-medium leading-[1.15] tracking-[-0.04em] lg:text-[2.75rem]">
          <Reveal as="span">It doesn’t just ask.</Reveal>
          <Reveal as="span" delay={160}>
            <span className="font-[Lora,Georgia,serif] font-normal italic tracking-[-0.045em] text-mint">
              It pays attention.
            </span>
          </Reveal>
        </h2>
        <ol ref={ref} className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {STAGES.map((s, k) => {
            const on = active === k;
            const delay = `${k * 450}ms`;
            return (
              <li key={s.title} className="relative pt-4">
                <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-deep-hi" />
                <span
                  aria-hidden
                  className="absolute left-0 top-0 h-px bg-moss transition-[width] duration-[900ms] ease-out"
                  style={{ width: seen ? "100%" : "0%", transitionDelay: delay }}
                />
                <span
                  aria-hidden
                  className={`absolute left-0 top-0 h-px w-full bg-mint transition-opacity duration-700 ${on ? "opacity-100" : "opacity-0"}`}
                />
                <span
                  aria-hidden
                  className={`absolute -top-[2.5px] left-0 size-[6px] rounded-full bg-mint transition duration-500 ${
                    seen ? "scale-100 opacity-100" : "scale-0 opacity-0"
                  } ${on ? "shadow-[0_0_0_4px_rgb(201_244_200/0.15)]" : ""}`}
                  style={{ transitionDelay: seen ? delay : "0ms" }}
                />
                <div
                  className={`transition duration-700 ease-out ${
                    seen ? "translate-y-0 opacity-100" : "motion-safe:translate-y-3 motion-safe:opacity-0"
                  }`}
                  style={{ transitionDelay: seen ? `${k * 450 + 250}ms` : "0ms" }}
                >
                  <span className={`text-xs transition-colors duration-500 ${on ? "text-mint" : "text-sage"}`} data-numeric>
                    {k + 1}
                  </span>
                  <h3 className={`mt-3 text-[1.0625rem] leading-snug transition-colors duration-500 ${on ? "text-mint" : "text-white"}`}>
                    {s.title}
                  </h3>
                  <p className={`mt-2.5 text-[0.8125rem] leading-[1.65] transition-colors duration-500 ${on ? "text-mist" : "text-sage"}`}>
                    {s.body}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function LandingThemeToggle() {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className="grid h-10 w-10 place-items-center rounded-full text-ink-soft hover:bg-surface-sunken hover:text-ink"
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
    </button>
  );
}

export function Landing({ signInBlock }: { signInBlock: ReactNode }) {
  const toForm = () => {
    document.getElementById("start")?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => document.getElementById("signin-email")?.focus({ preventScroll: true }), 350);
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-6 px-5 md:px-10 lg:h-[72px]">
          <a href="#top" className="flex items-center gap-2.5" aria-label="WePrepare">
            <img src="/logo.png" alt="" className="h-9 w-auto" />
            <span className="hidden text-[0.9375rem] font-semibold tracking-tight sm:inline">WePrepare<span className="text-brand">.</span></span>
          </a>
          <nav aria-label="Sections" className="hidden gap-8 text-[0.8125rem] text-ink-faint md:flex">
            <a href="#formats" className="hover:text-ink">Interview or discussion</a>
            <a href="#how" className="hover:text-ink">How a session runs</a>
          </nav>
          <div className="flex items-center gap-2">
            <LandingThemeToggle />
            <button
              type="button"
              onClick={toForm}
              className="h-10 rounded-full bg-pine px-5 text-[0.8125rem] font-semibold text-white hover:bg-pine-hover"
            >
              Sign in
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[46rem] overflow-hidden">
          <div className="landing-grid absolute inset-0" />
          <span className="landing-cell" style={{ left: 176, top: 88 }} />
          <span className="landing-cell" style={{ left: 44, top: 220, opacity: 0.7 }} />
          <span className="landing-cell" style={{ left: 264, top: 308 }} />
          <span className="landing-cell" style={{ left: 396, top: 44, opacity: 0.6 }} />
        </div>
        <section className="relative mx-auto grid max-w-[1280px] gap-12 px-5 pb-16 pt-10 md:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] lg:gap-16 lg:pb-24 lg:pt-14">
          <div className="landing-in min-w-0">
            <h1 className="text-[2.75rem] font-medium leading-[1.06] tracking-[-0.055em] sm:text-[3.5rem] lg:text-[3.875rem]">
              Your next interview.
              <span className="block font-[Lora,Georgia,serif] font-normal italic tracking-[-0.045em] text-brand">
                Not your first time.
              </span>
            </h1>
            <p className="mt-6 max-w-[34rem] text-[1.0625rem] leading-[1.65] text-ink-faint">
              Practise with AI interviewers and discussion partners who listen to what you say, ask a better
              follow-up, and leave you a clear next step.
            </p>

            <div id="start" className="mt-9 max-w-md scroll-mt-28">
              {signInBlock}
            </div>

            <div className="mt-10 flex items-center gap-4">
              <div className="flex" aria-hidden>
                {[
                  ["MR", "var(--color-mint)"],
                  ["AN", "var(--color-lilac)"],
                  ["VK", "var(--color-sand)"],
                ].map(([t, c]) => (
                  <span
                    key={t}
                    className="-mr-1.5 grid size-9 place-items-center rounded-full border-[3px] border-canvas text-[0.6875rem] font-semibold"
                    style={{ background: c }}
                  >
                    {t}
                  </span>
                ))}
                <span className="grid size-9 place-items-center rounded-full border-[3px] border-canvas bg-surface text-[0.625rem] font-semibold text-brand">
                  +36
                </span>
              </div>
              <p className="text-xs leading-relaxed text-ink-faint">
                <span className="text-ink">39 AI interviewers, each with a different view.</span>
                <br />A small panel for every session, never all 39.
              </p>
            </div>
          </div>

          <div className="landing-in min-w-0 lg:pt-2" style={{ animationDelay: "120ms" }}>
            <HeroVisual />
          </div>
        </section>

        <section id="formats" className="bg-surface">
          <div className="mx-auto max-w-[1280px] px-5 py-16 md:px-10 lg:py-20">
            <h2 className="max-w-[40rem] text-[2rem] font-medium leading-[1.15] tracking-[-0.04em] lg:text-[2.625rem]">
              Find your voice, in more than one kind of room.
            </h2>
            <p className="mt-4 max-w-[36rem] text-[0.9375rem] leading-[1.65] text-ink-faint">
              Think out loud, work through the awkward pause, and practise the conversations campus placements
              actually ask of you.
            </p>
            <div className="mt-10 grid gap-6 lg:grid-cols-2">
              <article className={`${CARD_LIFT} border border-line bg-canvas`}>
                <h3 className="text-[1.625rem] tracking-[-0.03em]">A panel, not a question bank.</h3>
                <p className="mt-3 text-[0.9375rem] leading-[1.65] text-ink-faint">
                  A live interview with a small panel drawn from <CountUp to={39} /> AI interviewers. Recruiters,
                  engineers and professors bring different lenses to the same answer.
                </p>
                <PanelList />
              </article>
              <article className={`${CARD_LIFT} bg-brand-soft`}>
                <h3 className="text-[1.625rem] tracking-[-0.03em]">Make a point. Make space, too.</h3>
                <p className="mt-3 text-[0.9375rem] leading-[1.65] text-ink-faint">
                  Join three to five AI participants with distinct personalities. Learn when to enter, how to build
                  on a point, and when to bring the room back.
                </p>
                <GroupDiscussionCard />
                <p className="mt-5 text-xs leading-relaxed text-brand">
                  We look beyond speaking time: starting, structuring, listening, building on others and closing.
                </p>
              </article>
            </div>
          </div>
        </section>

        <HowSection />

        <section className="mx-auto max-w-[1280px] px-5 py-16 md:px-10 lg:py-20">
          <Reveal>
            <div className="flex flex-col gap-8 rounded-[20px] bg-mint p-8 md:flex-row md:items-center md:justify-between md:p-12">
              <div>
                <p className="font-[Lora,Georgia,serif] text-[2rem] leading-[1.15] tracking-[-0.03em] text-night lg:text-[2.625rem]">
                  Get the first awkward answer out of the way.
                </p>
                <Reveal as="span" delay={350}>
                  <span className="mt-3 block text-[0.8125rem] text-pine">
                    Your next round can start with a little less unknown.
                  </span>
                </Reveal>
              </div>
              <button
                type="button"
                onClick={toForm}
                className="group relative h-12 shrink-0 overflow-hidden rounded-full bg-pine px-7 text-sm font-semibold text-white transition-colors hover:bg-pine-hover"
              >
                <span className="relative inline-flex items-center gap-2">
                  Start practising
                  <span aria-hidden className="transition-transform duration-300 group-hover:translate-x-1">→</span>
                </span>
                <span aria-hidden className="landing-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-1/4 -skew-x-12 bg-white/20" />
              </button>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 py-8 text-xs text-ink-faint md:px-10">
          <img src="/logo.png" alt="" className="h-7 w-auto" />
          <p className="landing-foot">A little more prepared, one conversation at a time.</p>
        </div>
      </footer>
    </div>
  );
}
