/**
 * M08's canvas, as data: the graph a student draws, the notes they keep beside
 * it, and the deterministic rules that turn both into questions.
 *
 * Written against plan_in_depth/M08_System_Design_Canvas.md (§2.4, §5, §6.2,
 * §6.3). No imports, so it runs under `npm test`.
 *
 * What is here: the 16 node kinds, label parsing (technology, replicas,
 * sharding key, TTL), notes with quantities and checked arithmetic, the five
 * phases, and phase-gated rules (FR-8.1 to 8.6, 8.9). What is not: the
 * interviewer's voice, scoring, sync and photo upload.
 */

/* ───────────────────────────── the palette ───────────────────────────── */

export type NodeKind =
  | "client" | "mobile" | "browser" | "cdn" | "load_balancer" | "api_gateway"
  | "service" | "worker" | "cache" | "db_sql" | "db_nosql" | "blob_store"
  | "queue" | "search_index" | "external_api" | "monitoring";

export interface KindInfo {
  kind: NodeKind;
  name: string;
  /** Two or three letters on the node: the palette is typed, so no free drawing. */
  tag: string;
  /** Keyboard creation (§6.1): press the key, the box appears. */
  key: string;
  /** Left to right: callers, edge, compute, helpers, storage. */
  tier: 0 | 1 | 2 | 3 | 4;
  tone: "edge" | "compute" | "data";
}

export const KINDS: KindInfo[] = [
  { kind: "client", name: "Client", tag: "CL", key: "c", tier: 0, tone: "edge" },
  { kind: "mobile", name: "Mobile app", tag: "MO", key: "m", tier: 0, tone: "edge" },
  { kind: "browser", name: "Browser", tag: "WB", key: "b", tier: 0, tone: "edge" },
  { kind: "cdn", name: "CDN", tag: "CDN", key: "n", tier: 1, tone: "edge" },
  { kind: "load_balancer", name: "Load balancer", tag: "LB", key: "l", tier: 1, tone: "edge" },
  { kind: "api_gateway", name: "API gateway", tag: "GW", key: "g", tier: 1, tone: "edge" },
  { kind: "service", name: "Service", tag: "SVC", key: "s", tier: 2, tone: "compute" },
  { kind: "worker", name: "Worker", tag: "WRK", key: "w", tier: 2, tone: "compute" },
  { kind: "cache", name: "Cache", tag: "CA", key: "k", tier: 3, tone: "compute" },
  { kind: "queue", name: "Queue", tag: "Q", key: "q", tier: 3, tone: "compute" },
  { kind: "search_index", name: "Search index", tag: "IDX", key: "i", tier: 3, tone: "compute" },
  { kind: "monitoring", name: "Monitoring", tag: "MON", key: "e", tier: 3, tone: "compute" },
  { kind: "db_sql", name: "SQL database", tag: "SQL", key: "d", tier: 4, tone: "data" },
  { kind: "db_nosql", name: "NoSQL database", tag: "NSQL", key: "o", tier: 4, tone: "data" },
  { kind: "blob_store", name: "Blob store", tag: "BLOB", key: "f", tier: 4, tone: "data" },
  { kind: "external_api", name: "External API", tag: "EXT", key: "x", tier: 4, tone: "data" },
];

export const KIND_BY_ID = Object.fromEntries(KINDS.map((k) => [k.kind, k])) as Record<NodeKind, KindInfo>;

/* ───────────────────────────── the phases ───────────────────────────── */

export const PHASES = [
  {
    id: "clarify",
    name: "Clarify",
    minutes: 4,
    nudge: "Before you draw anything: what do you want to ask? Put the answers in the notes.",
  },
  {
    id: "estimate",
    name: "Estimate",
    minutes: 3,
    nudge: "Do the arithmetic here, as notes: requests per second, storage per day, how long it is kept.",
  },
  {
    id: "design",
    name: "Design",
    minutes: 10,
    nudge: "Draw the happy path first. Name every box with what it is, not just what kind.",
  },
  {
    id: "scale",
    name: "Scale",
    minutes: 6,
    nudge: "Traffic is ten times what you planned. What breaks first, and what changes?",
  },
  {
    id: "failures",
    name: "Failures",
    minutes: 4,
    nudge: "Pick any two boxes and ask what happens when each one dies.",
  },
] as const;

export type PhaseId = (typeof PHASES)[number]["id"];
export const phaseIndex = (id: PhaseId): number => PHASES.findIndex((p) => p.id === id);

/* ───────────────────────────── the graph ───────────────────────────── */

export interface NodeAnnotations {
  technology: string | null;
  replicas: number | null;
  sharding_key: string | null;
  consistency: "strong" | "eventual" | null;
  ttl_s: number | null;
}

export interface DiagramNode {
  id: string;
  kind: NodeKind;
  label: string;
  x: number;
  y: number;
  created_at_ms: number;
  /** Drawing order: someone who draws the database first thinks bottom-up (§3.2). */
  order_index: number;
}

export interface DiagramEdge {
  id: string;
  src: string;
  dst: string;
  label: string;
  direction: "one_way" | "bidirectional";
  is_async: boolean;
  created_at_ms: number;
}

export type NoteKind = "assumption" | "requirement" | "estimate" | "tradeoff" | "answer_from_interviewer";

export const NOTE_KINDS: { kind: NoteKind; name: string }[] = [
  { kind: "requirement", name: "Requirement" },
  { kind: "assumption", name: "Assumption" },
  { kind: "estimate", name: "Estimate" },
  { kind: "tradeoff", name: "Trade-off" },
  { kind: "answer_from_interviewer", name: "Answer I was given" },
];

export interface Quantity {
  raw: string;
  value: number;
  unit: string;
}

export interface DesignNote {
  id: string;
  text: string;
  kind: NoteKind;
  quantities: Quantity[];
  /** null when there is no sum to check. A wrong one is a question, not a penalty. */
  arithmetic_ok: boolean | null;
  expected: string | null;
  created_at_ms: number;
}

export interface DiagramGraph {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  notes: DesignNote[];
  phase_timeline: [PhaseId, number][];
  source: "canvas";
  confirmed_by_user: true;
}

/* ───────────────────────── labels carry the meaning ───────────────────────── */

const TECHNOLOGIES = [
  "postgres", "postgresql", "mysql", "mariadb", "sqlite", "oracle", "redis", "memcached", "kafka",
  "rabbitmq", "sqs", "sns", "mongodb", "mongo", "dynamodb", "cassandra", "couchbase", "s3",
  "elasticsearch", "opensearch", "solr", "nginx", "haproxy", "cloudfront", "cloudflare", "envoy",
  "zookeeper", "etcd", "prometheus", "grafana",
];

const TTL_UNITS: Record<string, number> = { s: 1, sec: 1, m: 60, min: 60, h: 3600, hr: 3600, d: 86400, day: 86400 };

/** "Postgres (sharded by user_id, 2 replicas)" is the whole difference from "DB". */
export function parseLabel(label: string): NodeAnnotations {
  const text = label.toLowerCase();
  const technology = TECHNOLOGIES.find((t) => new RegExp(`\\b${t}\\b`).test(text)) ?? null;

  let replicas: number | null = null;
  const counted = /(\d+)\s*(?:x\s*)?(?:read\s*)?(?:replicas?|standbys?|followers?)/.exec(text);
  if (counted) replicas = Number(counted[1]);
  else if (/\b(replica|replicas|replicated|replication|standby|follower|failover|multi-az|primary[- ]secondary)\b/.test(text)) replicas = 2;

  const shard = /\bshard(?:ed|s|ing)?\s+(?:by|on|across|using)\s+`?([\w.]+)/.exec(text);
  const sharding_key = shard ? shard[1]! : null;

  const consistency = /\bstrong(?:ly)?\b/.test(text) ? "strong" : /\beventual(?:ly)?\b/.test(text) ? "eventual" : null;

  let ttl_s: number | null = null;
  const ttl = /\bttl\s*[:=]?\s*(\d+)\s*(s|sec|m|min|h|hr|d|day)?/.exec(text);
  if (ttl) ttl_s = Number(ttl[1]) * (TTL_UNITS[ttl[2] ?? "s"] ?? 1);

  return { technology, replicas, sharding_key, consistency, ttl_s };
}

/* ───────────────────────────── notes and numbers ───────────────────────────── */

const MAGNITUDE: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9 };
const BYTE_UNITS: Record<string, number> = { kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, pb: 1e15, byte: 1, bytes: 1 };

// One amount: "10M", "500 bytes", "5 GB/day", "86,400", "115 QPS".
const AMOUNT = /(\d[\d,]*(?:\.\d+)?)\s*(kb|mb|gb|tb|pb|bytes?|thousand|million|billion|k|m|b)?(?![a-z])\s*([a-z]+(?:\/[a-z]+)?|\/[a-z]+)?/gi;

interface Amount {
  value: number;
  /** Bytes are shown as bytes; counts as counts. */
  bytes: boolean;
  unit: string;
  raw: string;
}

function readAmount(text: string): Amount | null {
  AMOUNT.lastIndex = 0;
  const m = AMOUNT.exec(text);
  return m ? toAmount(m) : null;
}

function toAmount(m: RegExpExecArray): Amount {
  const n = Number(m[1]!.replace(/,/g, ""));
  const suffix = (m[2] ?? "").toLowerCase();
  const tail = (m[3] ?? "").toLowerCase();
  if (suffix in BYTE_UNITS) return { value: n * BYTE_UNITS[suffix]!, bytes: true, unit: tail, raw: m[0].trim() };
  const scale = suffix in MAGNITUDE ? MAGNITUDE[suffix]! : 1;
  return { value: n * scale, bytes: false, unit: tail, raw: m[0].trim() };
}

export function human(value: number, bytes: boolean): string {
  const steps: [number, string][] = bytes
    ? [[1e15, "PB"], [1e12, "TB"], [1e9, "GB"], [1e6, "MB"], [1e3, "KB"], [1, "bytes"]]
    : [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"], [1, ""]];
  for (const [size, name] of steps) {
    if (value >= size) {
      const n = value / size;
      const text = n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1).replace(/\.0$/, "") : n.toFixed(2).replace(/0$/, "").replace(/\.0$/, "");
      return `${text}${name ? " " + name : ""}`;
    }
  }
  return String(Math.round(value * 100) / 100);
}

/** Every number in a note, with its unit, for the chips beside it. */
export function quantitiesIn(text: string): Quantity[] {
  const found: Quantity[] = [];
  AMOUNT.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = AMOUNT.exec(text))) {
    const a = toAmount(m);
    if (!Number.isFinite(a.value)) continue;
    found.push({ raw: a.raw, value: a.value, unit: a.bytes ? "bytes" : a.unit });
  }
  return found;
}

/**
 * "10M × 500 bytes = 5 GB" is checked; "10M × 500 bytes = 50 GB" is not, and the
 * answer comes back as the question's material (§6.2). Anything that is not a
 * sum with a stated result returns null: most notes are prose.
 */
export function checkArithmetic(text: string): { ok: boolean | null; expected: string | null } {
  const sides = text.split("=");
  if (sides.length !== 2) return { ok: null, expected: null };
  const parts = sides[0]!.split(/\s*[×*÷]\s*|\s+x\s+|\s+\/\s+/i);
  const ops = [...sides[0]!.matchAll(/\s*([×*÷])\s*|\s+(x)\s+|\s+(\/)\s+/gi)].map((o) => (o[1] ?? o[2] ?? o[3])!.toLowerCase());
  if (parts.length < 2 || ops.length !== parts.length - 1) return { ok: null, expected: null };
  const amounts = parts.map((p) => readAmount(p));
  const result = readAmount(sides[1]!);
  if (!result || amounts.some((a) => !a)) return { ok: null, expected: null };

  let value = amounts[0]!.value;
  for (let i = 0; i < ops.length; i++) {
    const next = amounts[i + 1]!.value;
    value = ops[i] === "×" || ops[i] === "*" || ops[i] === "x" ? value * next : value / next;
  }
  if (!Number.isFinite(value)) return { ok: null, expected: null };
  const close = Math.abs(value - result.value) <= 0.1 * Math.max(Math.abs(value), Math.abs(result.value), 1e-9);
  const bytes = result.bytes || amounts.some((a) => a!.bytes);
  return { ok: close, expected: close ? null : human(value, bytes) };
}

export function makeNote(text: string, kind: NoteKind, at: number, id: string): DesignNote {
  const sum = checkArithmetic(text);
  return { id, text, kind, quantities: quantitiesIn(text), arithmetic_ok: sum.ok, expected: sum.expected, created_at_ms: at };
}

/* ───────────────────────────── the rules ───────────────────────────── */

export interface Finding {
  rule_id: string;
  severity: "blocker" | "significant" | "minor" | "observation";
  node_ids: string[];
  /** For the student: the question, never the detection. */
  probe: string;
  phase_required: PhaseId;
}

const SEVERITY_ORDER = { blocker: 0, significant: 1, minor: 2, observation: 3 } as const;

const mentions = (graph: Pick<DiagramGraph, "nodes" | "notes">, pattern: RegExp): boolean =>
  graph.nodes.some((n) => pattern.test(n.label)) || graph.notes.some((n) => pattern.test(n.text));

const ofKind = (graph: Pick<DiagramGraph, "nodes">, ...kinds: NodeKind[]) => graph.nodes.filter((n) => kinds.includes(n.kind));

const GENERIC_LABEL = /^(box|node|thing|item|block|component|x|y|z|a|b|c)\s*\d*$/i;

const name = (n: DiagramNode): string => n.label.trim() || KIND_BY_ID[n.kind].name;

interface Rule {
  id: string;
  severity: Finding["severity"];
  phase: PhaseId;
  run: (g: Pick<DiagramGraph, "nodes" | "edges" | "notes">) => { nodes: DiagramNode[]; probe: (nodes: DiagramNode[]) => string } | null;
}

const RULES: Rule[] = [
  {
    id: "no-estimate",
    severity: "significant",
    phase: "design",
    run: (g) =>
      g.notes.some((n) => n.quantities.length > 0 && (n.kind === "estimate" || n.kind === "requirement" || n.kind === "assumption"))
        ? null
        : { nodes: [], probe: () => "You are drawing without any numbers. How many requests a second, and how much data a day?" },
  },
  {
    id: "rw-ratio-missing",
    severity: "minor",
    phase: "design",
    run: (g) =>
      mentions(g, /\bread[- ]?(heavy|only)|write[- ]?heavy|read.{0,12}write|\bratio\b|\d+\s*:\s*\d+/i)
        ? null
        : { nodes: [], probe: () => "Is this read-heavy or write-heavy? Does the answer change which database you would choose?" },
  },
  {
    id: "generic-label",
    severity: "minor",
    phase: "design",
    run: (g) => {
      const vague = g.nodes.filter((n) => GENERIC_LABEL.test(n.label.trim()));
      return vague.length ? { nodes: vague, probe: (ns) => `What is "${ns[0]!.label.trim()}"? Most of what I would ask depends on what the box actually is.` } : null;
    },
  },
  {
    id: "nosql-tradeoff",
    severity: "significant",
    phase: "design",
    run: (g) => {
      const nosql = ofKind(g, "db_nosql");
      if (!nosql.length) return null;
      const said = g.notes.some((n) => n.kind === "tradeoff" && /sql|relational|join|transaction|consisten|acid|schema/i.test(n.text));
      return said ? null : { nodes: nosql, probe: (ns) => `You chose ${name(ns[0]!)}. What did you give up by not using a relational database here?` };
    },
  },
  {
    id: "single-service-capacity",
    severity: "significant",
    phase: "scale",
    run: (g) => {
      const services = ofKind(g, "service");
      const big = g.notes.some((n) => n.quantities.some((q) => q.value >= 1e6 && q.unit !== "bytes"));
      const spread = ofKind(g, "load_balancer", "worker", "queue").length > 0 || mentions(g, /\bshard|partition|horizontal/i);
      return services.length === 1 && big && !spread
        ? { nodes: services, probe: (ns) => `${name(ns[0]!)} is one box, and your notes say millions. Does that fit on one machine?` }
        : null;
    },
  },
  {
    id: "cache-invalidation",
    severity: "significant",
    phase: "scale",
    run: (g) => {
      const caches = ofKind(g, "cache");
      if (!caches.length) return null;
      const covered = caches.every((c) => parseLabel(c.label).ttl_s !== null) || mentions(g, /invalidat|\bttl\b|evict|write[- ]through|write[- ]behind|expire/i);
      return covered ? null : { nodes: caches, probe: (ns) => `How does ${name(ns[0]!)} find out that the data under it changed?` };
    },
  },
  {
    id: "queue-spike",
    severity: "significant",
    phase: "scale",
    run: (g) => {
      const queues = ofKind(g, "queue");
      if (!queues.length) return null;
      const consumed = ofKind(g, "worker").length > 0 && mentions(g, /autoscal|scale|consumers?|partition|backpressure|bounded|dead[- ]letter|\bdlq\b/i);
      return consumed ? null : { nodes: queues, probe: (ns) => `Traffic is ten times higher. What happens to ${name(ns[0]!)}, and who drains it?` };
    },
  },
  {
    id: "no-rate-limit",
    severity: "significant",
    phase: "scale",
    run: (g) => {
      const entry = g.edges.some((e) => {
        const from = g.nodes.find((n) => n.id === e.src);
        return from && ["client", "mobile", "browser"].includes(from.kind);
      });
      if (!entry || ofKind(g, "api_gateway").length || mentions(g, /rate[- ]?limit|throttl|token bucket|leaky bucket/i)) return null;
      return { nodes: ofKind(g, "client", "mobile", "browser").slice(0, 1), probe: () => "What stops me from calling this a million times a minute?" };
    },
  },
  {
    id: "sharding-key",
    severity: "significant",
    phase: "scale",
    run: (g) => {
      const vague = g.nodes.filter((n) => /\bshard|partition/i.test(n.label) && parseLabel(n.label).sharding_key === null && !/\b(by|on|key)\b/i.test(n.label));
      return vague.length ? { nodes: vague, probe: (ns) => `You said ${name(ns[0]!)} is sharded. On what key, and what happens to a hot one?` } : null;
    },
  },
  {
    id: "db-single-node",
    severity: "blocker",
    phase: "failures",
    run: (g) => {
      const single = ofKind(g, "db_sql", "db_nosql").filter((n) => (parseLabel(n.label).replicas ?? 0) < 2);
      return single.length ? { nodes: single, probe: (ns) => `What happens when ${name(ns[0]!)} goes down?` } : null;
    },
  },
];

/**
 * Phase-gated (FR-8.6, a gate): at minute three the student has drawn a client
 * and a box, and "no rate limiting" then would be absurd. A rule fires only once
 * the round has reached its phase, and it stops the moment the design or the
 * notes answer it, so a question that was answered does not come back.
 */
export function evaluate(graph: Pick<DiagramGraph, "nodes" | "edges" | "notes">, phase: PhaseId): Finding[] {
  const at = phaseIndex(phase);
  const out: Finding[] = [];
  for (const rule of RULES) {
    if (phaseIndex(rule.phase) > at) continue;
    const hit = rule.run(graph);
    if (!hit) continue;
    out.push({ rule_id: rule.id, severity: rule.severity, node_ids: hit.nodes.map((n) => n.id), probe: hit.probe(hit.nodes), phase_required: rule.phase });
  }
  // A wrong sum is a question too (EC-8.6): never a penalty, and never premature.
  for (const note of graph.notes) {
    if (note.arithmetic_ok === false && note.expected && at >= phaseIndex("estimate")) {
      out.push({
        rule_id: "arithmetic",
        severity: "observation",
        node_ids: [],
        probe: `Let me check that with you: "${note.text}". I get ${note.expected}. Which is right?`,
        phase_required: "estimate",
      });
    }
  }
  // Highest severity first; with many findings the interviewer asks only the top three (EC-8.2).
  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

/** What the student did well, in the report's own terms (§2.5). */
export function strengths(graph: Pick<DiagramGraph, "nodes" | "edges" | "notes">): string[] {
  const out: string[] = [];
  if (mentions({ nodes: [], notes: graph.notes }, /\bread[- ]?(heavy|only)|write[- ]?heavy|read.{0,12}write|\bratio\b/i)) out.push("Stated the read/write balance");
  if (graph.notes.some((n) => n.quantities.length > 0)) out.push("Put numbers in the notes");
  if (graph.notes.some((n) => n.arithmetic_ok === true)) out.push("Worked a sum and got it right");
  if (graph.notes.some((n) => n.kind === "tradeoff")) out.push("Wrote down a trade-off");
  if (graph.nodes.some((n) => parseLabel(n.label).technology)) out.push("Named real technologies, not just boxes");
  if (graph.edges.some((e) => e.is_async)) out.push("Showed something asynchronous");
  return out;
}

/** Where a new box goes: its tier's column, the next free row. Constraints keep the graph readable. */
export function slotFor(kind: NodeKind, nodes: DiagramNode[]): { x: number; y: number } {
  const tier = KIND_BY_ID[kind].tier;
  const x = 90 + tier * 195;
  const taken = nodes.filter((n) => Math.abs(n.x - x) < 40).map((n) => n.y);
  for (let row = 0; row < 7; row++) {
    const y = 60 + row * 78;
    if (!taken.some((t) => Math.abs(t - y) < 60)) return { x, y };
  }
  return { x: x + (nodes.length % 3) * 14, y: 60 + (nodes.length % 7) * 78 };
}
