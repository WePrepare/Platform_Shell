/**
 * M08's canvas (src/canvas/graph.ts): that no rule fires before its phase
 * (AC-8.2, a gate), that a question answered stays answered, and that a wrong
 * sum comes back as a question with the right figure in it (EC-8.6).
 *
 *   npm test
 */
import { checkArithmetic, evaluate, makeNote, parseLabel, quantitiesIn, slotFor, type DiagramEdge, type DiagramNode } from "../src/canvas/graph.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const node = (id: string, kind: DiagramNode["kind"], label: string): DiagramNode => ({ id, kind, label, x: 0, y: 0, created_at_ms: 0, order_index: 0 });
const edge = (src: string, dst: string): DiagramEdge => ({ id: `${src}-${dst}`, src, dst, label: "", direction: "one_way", is_async: false, created_at_ms: 0 });
const ids = (f: { rule_id: string }[]) => f.map((x) => x.rule_id).sort();

/* labels carry the meaning */
check("technology and replicas", parseLabel("Postgres (2 replicas)"), { technology: "postgres", replicas: 2, sharding_key: null, consistency: null, ttl_s: null });
check("sharding key", parseLabel("Cassandra sharded by user_id").sharding_key, "user_id");
check("ttl in minutes", parseLabel("Redis ttl 5m").ttl_s, 300);
check("a bare DB says nothing", parseLabel("DB").technology, null);

/* arithmetic */
check("a right sum", checkArithmetic("10M × 500 bytes = 5 GB"), { ok: true, expected: null });
check("a wrong sum names the right figure", checkArithmetic("10M × 500 bytes = 50 GB"), { ok: false, expected: "5 GB" });
check("a division", checkArithmetic("10M / 86400 = 115 QPS").ok, true);
check("prose is not a sum", checkArithmetic("reads dominate writes"), { ok: null, expected: null });
check("quantities with units", quantitiesIn("10M links a day, 500 bytes each").map((q) => q.value), [10_000_000, 500]);

/* a half-drawn design at the start: nothing fires before its phase (AC-8.2) */
const early = { nodes: [node("c", "client", "Client"), node("d", "db_sql", "DB")], edges: [edge("c", "d")], notes: [] };
check("clarify: silent", ids(evaluate(early, "clarify")), []);
check("estimate: silent", ids(evaluate(early, "estimate")), []);
check("design: the missing numbers", ids(evaluate(early, "design")), ["no-estimate", "rw-ratio-missing"]);
check("scale: the open entry point", ids(evaluate(early, "scale")).includes("no-rate-limit"), true);
check("failures: the single database", ids(evaluate(early, "failures")).includes("db-single-node"), true);

/* answering a question retires it */
const cacheless = { nodes: [node("s", "service", "Shortener"), node("k", "cache", "Redis")], edges: [edge("s", "k")], notes: [] };
check("cache with no story", ids(evaluate(cacheless, "scale")).includes("cache-invalidation"), true);
check(
  "a TTL in the label answers it",
  ids(evaluate({ ...cacheless, nodes: [cacheless.nodes[0]!, node("k", "cache", "Redis ttl 10m")] }, "scale")).includes("cache-invalidation"),
  false,
);
check(
  "a note answers it",
  ids(evaluate({ ...cacheless, notes: [makeNote("Invalidate on write", "tradeoff", 0, "n1")] }, "scale")).includes("cache-invalidation"),
  false,
);

/* replicas retire the database question */
const replicated = { nodes: [node("d", "db_sql", "Postgres, 2 replicas")], edges: [], notes: [] };
check("a replicated database is not a single point", ids(evaluate(replicated, "failures")).includes("db-single-node"), false);

/* labels: "box1" is a question */
check("generic labels", ids(evaluate({ nodes: [node("b", "service", "box1")], edges: [], notes: [] }, "design")).includes("generic-label"), true);

/* a wrong sum in the notes becomes a probe, never a penalty */
const wrong = { nodes: [], edges: [], notes: [makeNote("10M × 500 bytes = 50 GB", "estimate", 0, "n2")] };
const found = evaluate(wrong, "estimate").find((f) => f.rule_id === "arithmetic");
check("wrong sum is an observation", found?.severity, "observation");
check("but not before the estimate phase (AC-8.2)", evaluate(wrong, "clarify").some((f) => f.rule_id === "arithmetic"), false);
check("and names 5 GB", found?.probe.includes("5 GB"), true);

/* severity order: the top of the list is the thing that matters most */
const mixed = { nodes: [node("d", "db_sql", "DB"), node("b", "service", "box1")], edges: [], notes: [] };
check("a blocker leads", evaluate(mixed, "failures")[0]?.severity, "blocker");

/* new boxes land in their tier's column, one under another */
const first = slotFor("service", []);
const second = slotFor("service", [{ ...node("s1", "service", "A"), ...first }]);
check("same column", second.x, first.x);
check("next row down", second.y > first.y, true);
