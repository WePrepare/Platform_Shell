/**
 * M08's canvas: a typed palette, a board, the five phases, a notes panel and
 * the questions the design raises (plan_in_depth/M08_System_Design_Canvas.md).
 *
 * Runs in the browser and nowhere else, for now: the graph and its rules are
 * real (graph.ts), the interviewer's voice, scoring, sync between people and
 * photo upload are not built, and the page says so.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import {
  KINDS,
  KIND_BY_ID,
  NOTE_KINDS,
  PHASES,
  evaluate,
  makeNote,
  phaseIndex,
  slotFor,
  strengths,
  type DesignNote,
  type DiagramEdge,
  type DiagramGraph,
  type DiagramNode,
  type NodeKind,
  type NoteKind,
  type PhaseId,
} from "./graph";

const W = 140;
const H = 52;
const BOARD_W = 960;
const BOARD_H = 580;
const KEY = "ai:sysdesign-round";

const PROMPTS = [
  { id: "shortener", title: "A URL shortener", brief: "Design a URL shortener for 10M new links a day." },
  { id: "chat", title: "A chat service", brief: "Design one-to-one chat for 5M daily users, with message history." },
  { id: "limiter", title: "A rate limiter", brief: "Design a rate limiter that protects a public API shared by many teams." },
] as const;

interface Round {
  prompt: (typeof PROMPTS)[number]["id"];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  notes: DesignNote[];
  phase: PhaseId;
  /** Each phase and the moment it began, as clock time. Exported relative to the start. */
  timeline: [PhaseId, number][];
  startedAt: number;
}

const fresh = (): Round => {
  const now = Date.now();
  return { prompt: "shortener", nodes: [], edges: [], notes: [], phase: "clarify", timeline: [["clarify", now]], startedAt: now };
};

function load(): Round {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Round | null;
    if (raw && Array.isArray(raw.nodes) && Array.isArray(raw.edges) && Array.isArray(raw.notes) && raw.timeline?.length) return raw;
  } catch {
    /* a corrupt save is a fresh round, not an error */
  }
  return fresh();
}

const clock = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

const id = (): string => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

const TONE_FILL = { edge: "var(--color-surface-sunken)", compute: "var(--color-brand-soft)", data: "var(--color-reported-soft)" } as const;
const TONE_INK = { edge: "var(--color-ink-soft)", compute: "var(--color-brand)", data: "var(--color-reported)" } as const;

const SEVERITY_CHIP: Record<string, string> = {
  blocker: "bg-contested-soft text-contested",
  significant: "bg-reported-soft text-reported",
  minor: "bg-surface-sunken text-ink-soft",
  observation: "bg-surface-sunken text-ink-soft",
};

const buttonClass =
  "inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-50";

/** Where a line leaves a box: on its border, not its middle. */
function edgePoint(from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return from;
  const t = Math.min(dx !== 0 ? W / 2 / Math.abs(dx) : Infinity, dy !== 0 ? H / 2 / Math.abs(dy) : Infinity);
  return { x: from.x + dx * t, y: from.y + dy * t };
}

type Gesture = { type: "drag"; id: string; dx: number; dy: number } | { type: "link"; src: string };

export function Canvas() {
  const [round, setRound] = useState<Round>(load);
  const [selected, setSelected] = useState<{ type: "node" | "edge"; id: string } | null>(null);
  const [link, setLink] = useState<{ src: string; x: number; y: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [confirmClear, setConfirmClear] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftKind, setDraftKind] = useState<NoteKind>("requirement");
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(round));
    } catch {
      /* private mode: the round lives until the tab closes */
    }
  }, [round]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const phase = PHASES[phaseIndex(round.phase)]!;
  const enteredAt = round.timeline[round.timeline.length - 1]![1];
  const inPhase = now - enteredAt;
  const over = inPhase > phase.minutes * 60_000;

  const findings = useMemo(() => evaluate(round, round.phase), [round]);
  const good = useMemo(() => strengths(round), [round]);
  const flagged = useMemo(() => new Set(findings.flatMap((f) => f.node_ids)), [findings]);
  const byId = useMemo(() => new Map(round.nodes.map((n) => [n.id, n])), [round.nodes]);

  const patch = useCallback((change: Partial<Round>) => setRound((r) => ({ ...r, ...change })), []);

  const addNode = useCallback((kind: NodeKind) => {
    // The id is made out here: an updater may run twice, and the selection must name the box that stays.
    const nodeId = id();
    setRound((r) => {
      const slot = slotFor(kind, r.nodes);
      const node: DiagramNode = { id: nodeId, kind, label: "", ...slot, created_at_ms: Date.now() - r.startedAt, order_index: r.nodes.length };
      return { ...r, nodes: [...r.nodes, node] };
    });
    setSelected({ type: "node", id: nodeId });
  }, []);

  const connect = useCallback((src: string, dst: string) => {
    if (src === dst) return;
    const edgeId = id();
    setRound((r) => {
      if (r.edges.some((e) => e.src === src && e.dst === dst)) return r;
      const edge: DiagramEdge = { id: edgeId, src, dst, label: "", direction: "one_way", is_async: false, created_at_ms: Date.now() - r.startedAt };
      return { ...r, edges: [...r.edges, edge] };
    });
    setSelected({ type: "edge", id: edgeId });
  }, []);

  const removeSelected = useCallback(() => {
    if (!selected) return;
    setRound((r) =>
      selected.type === "node"
        ? { ...r, nodes: r.nodes.filter((n) => n.id !== selected.id), edges: r.edges.filter((e) => e.src !== selected.id && e.dst !== selected.id) }
        : { ...r, edges: r.edges.filter((e) => e.id !== selected.id) },
    );
    setSelected(null);
  }, [selected]);

  const editNode = (nodeId: string, change: Partial<DiagramNode>) =>
    setRound((r) => ({ ...r, nodes: r.nodes.map((n) => (n.id === nodeId ? { ...n, ...change } : n)) }));
  const editEdge = (edgeId: string, change: Partial<DiagramEdge>) =>
    setRound((r) => ({ ...r, edges: r.edges.map((e) => (e.id === edgeId ? { ...e, ...change } : e)) }));

  /* ── the board: one place for every pointer, so a drag never loses its box ── */

  const point = (e: ReactPointerEvent) => {
    const el = svg.current!;
    const p = el.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const q = p.matrixTransform(el.getScreenCTM()!.inverse());
    return { x: q.x, y: q.y };
  };

  const startDrag = (e: ReactPointerEvent, n: DiagramNode) => {
    e.stopPropagation();
    setSelected({ type: "node", id: n.id });
    const p = point(e);
    gesture.current = { type: "drag", id: n.id, dx: p.x - n.x, dy: p.y - n.y };
    svg.current!.setPointerCapture(e.pointerId);
  };

  const startLink = (e: ReactPointerEvent, n: DiagramNode) => {
    e.stopPropagation();
    gesture.current = { type: "link", src: n.id };
    setLink({ src: n.id, x: n.x, y: n.y });
    svg.current!.setPointerCapture(e.pointerId);
  };

  const onMove = (e: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const p = point(e);
    if (g.type === "drag") {
      const x = Math.min(BOARD_W - W / 2, Math.max(W / 2, p.x - g.dx));
      const y = Math.min(BOARD_H - H / 2, Math.max(H / 2, p.y - g.dy));
      setRound((r) => ({ ...r, nodes: r.nodes.map((n) => (n.id === g.id ? { ...n, x, y } : n)) }));
    } else {
      setLink({ src: g.src, x: p.x, y: p.y });
    }
  };

  const onUp = (e: ReactPointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (svg.current?.hasPointerCapture(e.pointerId)) svg.current.releasePointerCapture(e.pointerId);
    if (g?.type === "link") {
      const p = point(e);
      const target = round.nodes.find((n) => n.id !== g.src && Math.abs(p.x - n.x) <= W / 2 && Math.abs(p.y - n.y) <= H / 2);
      if (target) connect(g.src, target.id);
    }
    setLink(null);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.matches("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSelected();
      return;
    }
    const kind = KINDS.find((k) => k.key === e.key.toLowerCase());
    if (kind) {
      // The board owns these keys while it has focus, so the app's own shortcuts never see them.
      e.stopPropagation();
      addNode(kind.kind);
    }
  };

  /* ── phases and notes ── */

  const goTo = (to: number) => {
    const next = PHASES[to];
    if (!next || next.id === round.phase) return;
    setRound((r) => ({ ...r, phase: next.id, timeline: [...r.timeline, [next.id, Date.now()]] }));
    setDraftKind(next.id === "clarify" ? "requirement" : next.id === "estimate" ? "estimate" : next.id === "design" ? "assumption" : "tradeoff");
  };

  const addNote = () => {
    const text = draft.trim();
    if (!text) return;
    setRound((r) => ({ ...r, notes: [...r.notes, makeNote(text, draftKind, Date.now() - r.startedAt, id())] }));
    setDraft("");
  };

  const exportJson = () => {
    const graph: DiagramGraph = {
      nodes: round.nodes,
      edges: round.edges,
      notes: round.notes,
      phase_timeline: round.timeline.map(([p, at]) => [p, at - round.startedAt]),
      source: "canvas",
      confirmed_by_user: true,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(graph, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "system-design.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const prompt = PROMPTS.find((p) => p.id === round.prompt) ?? PROMPTS[0];
  const pick = selected?.type === "node" ? byId.get(selected.id) : undefined;
  const pickEdge = selected?.type === "edge" ? round.edges.find((e) => e.id === selected.id) : undefined;
  const shown = findings.slice(0, 3);
  const asking = phaseIndex(round.phase) >= phaseIndex("design");

  return (
    <div>
      {/* the question and the five phases: the shape of the round is the teaching (§2.2) */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <label className="flex items-center gap-2 text-xs font-medium text-ink-faint" htmlFor="sd-prompt">
              The question
              <select
                id="sd-prompt"
                value={round.prompt}
                onChange={(e) => patch({ prompt: e.target.value as Round["prompt"] })}
                className="h-7 rounded-md border border-line bg-surface px-2 text-xs text-ink"
              >
                {PROMPTS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <p className="mt-2 text-lg font-semibold text-ink">“{prompt.brief}”</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className={buttonClass} onClick={exportJson} disabled={!round.nodes.length && !round.notes.length}>
              Download JSON
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  window.setTimeout(() => setConfirmClear(false), 3000);
                  return;
                }
                setRound(fresh());
                setSelected(null);
                setConfirmClear(false);
              }}
            >
              {confirmClear ? "Click again to clear it all" : "Start over"}
            </button>
          </div>
        </div>

        <ol className="mt-5 grid grid-cols-5 gap-2" aria-label="The five phases">
          {PHASES.map((p, i) => {
            const at = phaseIndex(round.phase);
            const state = i < at ? "done" : i === at ? "now" : "next";
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={state === "now" ? "step" : undefined}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                    state === "now" ? "border-brand bg-brand-soft" : "border-line bg-surface hover:border-line-strong"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full text-[0.6875rem] ${
                        state === "next" ? "border border-line-strong text-ink-faint" : "bg-brand text-white"
                      }`}
                    >
                      {state === "done" ? "✓" : i + 1}
                    </span>
                    {p.name}
                  </span>
                  <span className="mt-1 block text-[0.6875rem] text-ink-faint" data-numeric>
                    {state === "now" ? (
                      <span className={over ? "font-medium text-reported" : ""}>
                        {clock(inPhase)} of {p.minutes}:00
                      </span>
                    ) : (
                      `${p.minutes} min`
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">{phase.nudge}</p>
          <div className="flex gap-2">
            <button type="button" className={buttonClass} onClick={() => goTo(phaseIndex(round.phase) - 1)} disabled={phaseIndex(round.phase) === 0}>
              Back
            </button>
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-lg bg-brand px-3 text-xs font-medium text-white disabled:opacity-50"
              onClick={() => goTo(phaseIndex(round.phase) + 1)}
              disabled={phaseIndex(round.phase) === PHASES.length - 1}
            >
              Next phase
            </button>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="panel overflow-hidden p-0" onKeyDown={onKeyDown}>
          <div className="flex flex-wrap gap-1.5 border-b border-line p-3" role="toolbar" aria-label="Palette">
            {KINDS.map((k) => (
              <button
                key={k.kind}
                type="button"
                onClick={() => addNode(k.kind)}
                title={`${k.name} — key ${k.key.toUpperCase()}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink hover:border-brand"
              >
                <span className="rounded px-1 text-[0.625rem] font-semibold" style={{ background: TONE_FILL[k.tone], color: TONE_INK[k.tone] }}>
                  {k.tag}
                </span>
                {k.name}
              </button>
            ))}
          </div>

          <svg
            ref={svg}
            viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
            tabIndex={0}
            role="application"
            aria-label="Design board. Press a palette key to add a box, Delete to remove the selected one."
            className="block w-full touch-none bg-surface outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            style={{ backgroundImage: "radial-gradient(var(--color-line) 1px, transparent 1px)", backgroundSize: "24px 24px" }}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setSelected(null);
              (e.currentTarget as SVGSVGElement).focus({ preventScroll: true });
            }}
          >
            <defs>
              <marker id="sd-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill="var(--color-ink-faint)" />
              </marker>
            </defs>

            {round.edges.map((e) => {
              const a = byId.get(e.src);
              const b = byId.get(e.dst);
              if (!a || !b) return null;
              const p1 = edgePoint(a, b);
              const p2 = edgePoint(b, a);
              const on = selected?.type === "edge" && selected.id === e.id;
              return (
                <g key={e.id} onPointerDown={(ev) => { ev.stopPropagation(); setSelected({ type: "edge", id: e.id }); }} className="cursor-pointer">
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="transparent" strokeWidth={16} />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={on ? "var(--color-brand)" : "var(--color-ink-faint)"}
                    strokeWidth={on ? 2.5 : 1.75}
                    strokeDasharray={e.is_async ? "6 5" : undefined}
                    markerEnd="url(#sd-arrow)"
                    markerStart={e.direction === "bidirectional" ? "url(#sd-arrow)" : undefined}
                  />
                  {e.label && (
                    <text
                      x={(p1.x + p2.x) / 2}
                      y={(p1.y + p2.y) / 2 - 6}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--color-ink-soft)"
                      style={{ paintOrder: "stroke", stroke: "var(--color-surface)", strokeWidth: 4 }}
                    >
                      {e.label}
                    </text>
                  )}
                </g>
              );
            })}

            {link && byId.get(link.src) && (
              <line
                x1={byId.get(link.src)!.x}
                y1={byId.get(link.src)!.y}
                x2={link.x}
                y2={link.y}
                stroke="var(--color-brand)"
                strokeWidth={2}
                strokeDasharray="4 4"
              />
            )}

            {round.nodes.map((n) => {
              const k = KIND_BY_ID[n.kind];
              const on = selected?.type === "node" && selected.id === n.id;
              const text = n.label.trim() || k.name;
              return (
                <g key={n.id} transform={`translate(${n.x - W / 2} ${n.y - H / 2})`} className="group cursor-grab active:cursor-grabbing" onPointerDown={(e) => startDrag(e, n)}>
                  <rect
                    width={W}
                    height={H}
                    rx={12}
                    fill="var(--color-surface)"
                    stroke={on ? "var(--color-brand)" : "var(--color-line-strong)"}
                    strokeWidth={on ? 2.5 : 1.25}
                  />
                  <rect x={7} y={H / 2 - 12} width={34} height={24} rx={7} fill={TONE_FILL[k.tone]} />
                  <text x={24} y={H / 2 + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={TONE_INK[k.tone]}>
                    {k.tag}
                  </text>
                  <text x={49} y={n.label.trim() ? H / 2 - 3 : H / 2 + 4} fontSize="12.5" fontWeight="600" fill={n.label.trim() ? "var(--color-ink)" : "var(--color-ink-faint)"}>
                    {text.length > 15 ? `${text.slice(0, 14)}…` : text}
                    <title>{text}</title>
                  </text>
                  {n.label.trim() && (
                    <text x={49} y={H / 2 + 12} fontSize="9.5" fill="var(--color-ink-faint)">
                      {k.name}
                    </text>
                  )}
                  {flagged.has(n.id) && <circle cx={W - 9} cy={9} r={4.5} fill="var(--color-reported)" />}
                  <g
                    className={`cursor-crosshair ${on ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                    onPointerDown={(e) => startLink(e, n)}
                  >
                    {/* A wide invisible target around a small dot: the dot alone is fiddly to grab. */}
                    <circle cx={W} cy={H / 2} r={16} fill="transparent" />
                    <circle cx={W} cy={H / 2} r={6} fill="var(--color-brand)" />
                    <title>Drag to another box to connect them</title>
                  </g>
                </g>
              );
            })}

            {round.nodes.length === 0 && (
              <text x={BOARD_W / 2} y={BOARD_H / 2} textAnchor="middle" fontSize="15" fill="var(--color-ink-faint)">
                Pick a box from the palette, or press its key (C for a client, S for a service, D for a database).
              </text>
            )}
          </svg>

          <div className="min-h-[3.25rem] border-t border-line px-4 py-3 text-sm">
            {pick ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-ink-faint">
                  Name it
                  <input
                    value={pick.label}
                    onChange={(e) => editNode(pick.id, { label: e.target.value })}
                    placeholder="Postgres, sharded by user_id, 2 replicas"
                    className="h-8 w-80 max-w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-ink-faint">
                  Kind
                  <select value={pick.kind} onChange={(e) => editNode(pick.id, { kind: e.target.value as NodeKind })} className="h-8 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
                    {KINDS.map((k) => (
                      <option key={k.kind} value={k.kind}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className={buttonClass} onClick={removeSelected}>
                  Delete box
                </button>
              </div>
            ) : pickEdge ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-ink-faint">
                  Label
                  <input
                    value={pickEdge.label}
                    onChange={(e) => editEdge(pickEdge.id, { label: e.target.value })}
                    placeholder="read, async, 10k QPS"
                    className="h-8 w-56 rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                  <input type="checkbox" checked={pickEdge.is_async} onChange={(e) => editEdge(pickEdge.id, { is_async: e.target.checked })} />
                  Asynchronous
                </label>
                <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                  <input
                    type="checkbox"
                    checked={pickEdge.direction === "bidirectional"}
                    onChange={(e) => editEdge(pickEdge.id, { direction: e.target.checked ? "bidirectional" : "one_way" })}
                  />
                  Both ways
                </label>
                <button type="button" className={buttonClass} onClick={removeSelected}>
                  Delete arrow
                </button>
              </div>
            ) : (
              <p className="text-xs text-ink-faint">
                Click a box to name it. Drag the green dot on its edge to another box to connect them. Boxes are named by what they are, not only their kind: “Postgres”, not “DB”.
              </p>
            )}
          </div>
        </section>

        <div className="space-y-5">
          <section className="panel p-5">
            <p className="text-xs font-medium text-ink-faint">Notes</p>
            <p className="mt-1 text-xs text-ink-faint">Assumptions, answers and the numbers. Sums are checked as you write them.</p>
            <ul className="mt-3 space-y-2">
              {round.notes.map((n) => (
                <li key={n.id} className="rounded-lg border border-line bg-surface-sunken/50 px-3 py-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-ink">{n.text}</span>
                    <button type="button" className="shrink-0 text-xs text-ink-faint hover:text-ink" onClick={() => setRound((r) => ({ ...r, notes: r.notes.filter((x) => x.id !== n.id) }))} aria-label="Delete note">
                      ×
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
                    <span className="rounded-full bg-surface px-2 py-0.5 text-ink-faint">{NOTE_KINDS.find((k) => k.kind === n.kind)?.name}</span>
                    {n.arithmetic_ok === true && <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand">sum checks out</span>}
                    {n.arithmetic_ok === false && <span className="rounded-full bg-reported-soft px-2 py-0.5 font-medium text-reported">worth rechecking · I get {n.expected}</span>}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) addNote();
                }}
                rows={2}
                placeholder="10M links a day × 500 bytes = 5 GB a day"
                className="w-full resize-none rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <select value={draftKind} onChange={(e) => setDraftKind(e.target.value as NoteKind)} className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink" aria-label="Kind of note">
                  {NOTE_KINDS.map((k) => (
                    <option key={k.kind} value={k.kind}>
                      {k.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="inline-flex h-8 items-center rounded-lg bg-brand px-3 text-xs font-medium text-white disabled:opacity-50" onClick={addNote} disabled={!draft.trim()}>
                  Add note
                </button>
              </div>
            </div>
          </section>

          <section className="panel p-5">
            <p className="text-xs font-medium text-ink-faint">Questions your design raises</p>
            {!asking && findings.length === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">Nothing to ask yet. Questions start once you are designing, so there is room to think first.</p>
            ) : findings.length === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">Nothing open at this phase. Move on, or add more detail and see what it raises.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {shown.map((f, i) => (
                  <li key={`${f.rule_id}-${i}`} className="text-sm">
                    <span className={`mr-2 inline-flex rounded-full px-2 py-0.5 text-[0.6875rem] font-medium ${SEVERITY_CHIP[f.severity]}`}>{f.severity}</span>
                    <span className="text-ink">{f.probe}</span>
                    {f.node_ids.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {f.node_ids.map((nid) => (
                          <button key={nid} type="button" className="rounded-full border border-line px-2 py-0.5 text-[0.6875rem] text-ink-soft hover:border-brand" onClick={() => setSelected({ type: "node", id: nid })}>
                            {byId.get(nid)?.label.trim() || (byId.get(nid) && KIND_BY_ID[byId.get(nid)!.kind].name)}
                          </button>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {findings.length > shown.length && <p className="mt-3 text-xs text-ink-faint">{findings.length - shown.length} more once these are answered. A real interviewer asks the top few, not everything.</p>}
            <p className="mt-4 border-t border-line pt-3 text-xs text-ink-faint">
              Questions come from rules over your diagram and notes, and go away once your design answers them. There is no live interviewer yet, and nothing here is scored.
            </p>
          </section>

          {good.length > 0 && (
            <section className="panel p-5">
              <p className="text-xs font-medium text-ink-faint">Going well</p>
              <ul className="mt-3 space-y-1.5 text-sm text-ink">
                {good.map((g) => (
                  <li key={g} className="flex items-start gap-2">
                    <span className="mt-0.5 text-brand">✓</span>
                    {g}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
