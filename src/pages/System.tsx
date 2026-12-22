/**
 * What every module is missing, side by side.
 *
 * Each module already answers this about itself at /v1/deps, and each module's
 * own DepsPage renders that answer. What no single module can show is the
 * SHAPE: M04 is down, so three separate modules each lost a different feature
 * and each says so in its own words. That is the connective tissue as an
 * observable fact rather than a claim in a document, and it only exists here.
 *
 * Requests go through /sys/<mod>/... — a per-module proxy prefix — because
 * /v1/deps is the one path every backend serves, so it is the one path a
 * noun-routed proxy cannot disambiguate.
 */
import { useQueries, useQuery } from "@tanstack/react-query";
import { DependencyTable, type DependencyStatus, useSession } from "@ai/core";

import { BACKENDS } from "../lib/backends";
import { SDC_WEB } from "../lib/sdc";

interface Health {
  status: string;
  module: string;
}

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  return (await r.json()) as T;
}

/**
 * /v1/deps has two shapes on this platform: a bare list (M01, M02, M06), and
 * `{module, dependencies: [...], note}` (M04, M05, M13, M15). The second
 * used to be read as ONE dependency — a nameless row saying "down, no
 * base_url" under three healthy modules (2026-10-08). A bare object with a
 * `module_id` is one dependency, as before.
 */
function asList(payload: unknown): DependencyStatus[] {
  if (Array.isArray(payload)) return payload as DependencyStatus[];
  if (payload && typeof payload === "object") {
    const wrapped = (payload as { dependencies?: unknown }).dependencies;
    if (Array.isArray(wrapped)) return wrapped as DependencyStatus[];
    if ("module_id" in payload) return [payload as DependencyStatus];
  }
  return [];
}

/** What a module says about itself beside its list — M04: "a root". */
function noteOf(payload: unknown): string | null {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const note = (payload as { note?: unknown }).note;
    return typeof note === "string" ? note : null;
  }
  return null;
}

/**
 * What runs outside module.json's list (21 Dec live run, #141). The System
 * design canvas (M08) is its own app on its own port, framed by
 * /system-design, so it was missing here while it was down and its page said
 * "unavailable". Checked the way that page checks it: a request without CORS
 * still says whether anything answers.
 */
function FramedApps() {
  const canvas = useQuery({
    queryKey: ["sys", "m08", "canvas"],
    enabled: Boolean(SDC_WEB),
    queryFn: () => fetch(SDC_WEB, { mode: "no-cors", signal: AbortSignal.timeout(6000) }).then(() => true),
    retry: false,
    refetchInterval: 15_000,
  });
  return (
    <section aria-labelledby="framed" className="mt-10">
      <h2 id="framed" className="text-sm font-medium text-ink-soft">
        Apps framed from their own servers
      </h2>
      <div className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <p className="text-sm font-semibold text-ink">M08 · System Design Canvas</p>
          <span className="ml-auto">
            {!SDC_WEB ? (
              <span className="provenance">not on this site</span>
            ) : canvas.isPending ? (
              <span className="provenance">checking…</span>
            ) : canvas.isSuccess ? (
              <span className="rounded-full border border-confirmed-line bg-confirmed-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-confirmed">
                up
              </span>
            ) : (
              <span className="rounded-full border border-contested-line bg-contested-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-contested">
                not running
              </span>
            )}
          </span>
          <p className="w-full text-sm text-ink-soft">
            The Practice tab of System design. While it is down that tab says so; the episodes still play.
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs text-ink-faint">
        M23, the presence layer, has no server: it runs inside the interview screen.
      </p>
    </section>
  );
}

export function System() {
  const health = useQueries({
    queries: BACKENDS.map((b) => ({
      queryKey: ["sys", b.id, "health"],
      queryFn: () => getJson<Health>(`/sys/${b.id}${b.health}`),
      retry: 0,
      refetchInterval: 15_000,
    })),
  });

  const deps = useQueries({
    queries: BACKENDS.map((b) => ({
      queryKey: ["sys", b.id, "deps"],
      queryFn: () => getJson<unknown>(`/sys/${b.id}/v1/deps`),
      retry: 0,
      refetchInterval: 15_000,
    })),
  });

  // Up = its health check answered 200, as a load balancer judges it. Bodies
  // differ (`{status: "ok"}` mostly, M07's `{ok: true}`), so the body never decides.
  const upCount = health.filter((h) => h.isSuccess).length;
  // A placement officer checks what is running; an admin also fixes it, so only an admin sees ports (2026-12-10).
  const admin = useSession()?.role === "admin";

  // No container: the frame owns width and padding for every page.
  return (
    <>
      <header className="border-b border-line pb-7">
        <p className="rule-label">System</p>
        <h1 className="mt-2.5 text-title font-semibold text-ink">
          {BACKENDS.length} services, and what each one needs
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
          Which parts of WePrepare are running right now, checked every fifteen seconds. A part
          that is down turns off only the features that need it, and says so where they are.
        </p>
        <p className="mt-4 text-sm text-ink-soft">
          <span className="text-2xl font-semibold tracking-tight text-ink" data-numeric>
            {upCount}
          </span>
          <span className="ml-1.5 text-ink-faint">of {BACKENDS.length} responding</span>
        </p>
      </header>

      {/* Round 3: one box of rows, not nineteen cards. */}
      <div className="mt-7 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {BACKENDS.map((b, i) => {
          const h = health[i];
          const d = deps[i];
          const up = h.isSuccess;

          return (
            <section key={b.id} className="min-w-0 px-5 py-4">
              <header className="flex flex-wrap items-center gap-3">
                <h2 className="text-sm font-semibold text-ink">{b.label}</h2>
                {admin && <span className="provenance">:{b.port}</span>}
                <span className="ml-auto">
                  {h.isPending ? (
                    <span className="provenance">checking…</span>
                  ) : up ? (
                    <span className="rounded-full border border-confirmed-line bg-confirmed-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-confirmed">
                      up
                    </span>
                  ) : (
                    <span className="rounded-full border border-contested-line bg-contested-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-contested">
                      not running
                    </span>
                  )}
                </span>
              </header>

              <div className="mt-2">
                {d.isPending && <p className="provenance">reading dependencies…</p>}
                {/* "While it is down" was said of modules that were up and simply publish no list (M03, M07). */}
                {d.isError && (
                  <p className="text-sm text-ink-soft">
                    {up ? "This service doesn't list what it needs." : "Can't ask what it needs while it isn't running."}
                  </p>
                )}
                {d.data !== undefined &&
                  (asList(d.data).length === 0 && noteOf(d.data) ? (
                    <p className="text-sm text-ink-soft">{noteOf(d.data)}</p>
                  ) : (
                    <details>
                      <summary className="cursor-pointer select-none text-sm text-ink-soft hover:text-ink">
                        What it needs ({asList(d.data).length})
                      </summary>
                      <div className="mt-3">
                        <DependencyTable statuses={asList(d.data)} />
                      </div>
                    </details>
                  ))}
              </div>
            </section>
          );
        })}
      </div>
      <FramedApps />
    </>
  );
}
