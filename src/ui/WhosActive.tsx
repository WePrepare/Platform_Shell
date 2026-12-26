/** Who is using the app, for the team (26 Dec 2026): who is on it now, for how long, and what they opened. */
import { useQuery } from "@tanstack/react-query";

import { ErrorNote, SkeletonRows, api } from "@ai/core";

import { ACTIVITY, NOW_MS, ago, placeName, sinceMs, spent, tally, tried, type Person, type Place } from "../lib/activity";

/** People shown before the rest are folded. */
const SHOWN = 8;

function Rows({ people, now, places }: { people: Person[]; now: string; places: Place[] }) {
  return (
    <ul className="divide-y divide-line">
      {people.map((p) => {
        const since = sinceMs(p, now);
        const here = since < NOW_MS;
        const opened = tried(p, places);
        const where = placeName(p.page, places);
        return (
          <li key={`${p.email}-${p.first}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3.5">
            <div className="min-w-0 flex-1 basis-72">
              <p className="break-words text-sm font-medium text-ink">
                {p.email || "A guest"}
                {p.role !== "student" && <span className="font-normal text-ink-faint"> · staff</span>}
              </p>
              <p className="mt-0.5 text-xs text-ink-faint">
                {opened.length > 0 ? `Opened ${opened.join(", ")}` : "Signed in, nothing opened yet"}
              </p>
            </div>
            <div className="text-sm sm:text-right" data-numeric>
              <p className={here ? "font-medium text-confirmed" : "text-ink-soft"}>
                {here ? `Active now${where ? ` · ${where}` : ""}` : ago(since)}
              </p>
              <p className="mt-0.5 text-xs text-ink-faint">
                {p.minutes_day > 0 && p.minutes_day < p.minutes ? `${spent(p.minutes_day)} in 24 hours, ${spent(p.minutes)} in all` : `${spent(p.minutes)} in all`}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function WhosActive({ places }: { places: Place[] }) {
  const seen = useQuery({
    queryKey: ["activity"],
    queryFn: () => api.get<{ now: string; people: Person[]; registered: string[] }>(ACTIVITY),
    refetchInterval: 30_000,
  });
  const people = seen.data?.people ?? [];
  const now = seen.data?.now ?? "";
  /** Signed in before this was switched on, and not back since. */
  const before = seen.data?.registered ?? [];
  const n = tally(people, now);

  return (
    <section aria-labelledby="active" className="mt-8">
      <h2 id="active" className="text-lg font-semibold text-ink">
        Who's using it
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        What each person opened is counted from when this was switched on, 26 December. The team's own accounts are left out.
      </p>
      <div className="mt-4">
        {seen.data ? (
          <>
            <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3">
              {[
                [n.active, "active now"],
                [n.day, "in the last 24 hours"],
                [people.filter((p) => p.email).length + before.length, "registered"],
              ].map(([count, label]) => (
                <div key={label}>
                  <dt className="text-2xl font-semibold tracking-tight text-ink" data-numeric>{count}</dt>
                  <dd className="text-xs text-ink-faint">{label}</dd>
                </div>
              ))}
            </dl>
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              {people.length === 0 ? (
                <p className="px-5 py-4 text-sm text-ink-soft">Nobody has used the app since this was switched on.</p>
              ) : (
                <Rows people={people.slice(0, SHOWN)} now={now} places={places} />
              )}
              {people.length > SHOWN && (
                <details className="border-t border-line">
                  <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-ink-soft hover:text-ink">
                    {people.length - SHOWN} more
                  </summary>
                  <Rows people={people.slice(SHOWN)} now={now} places={places} />
                </details>
              )}
              {before.length > 0 && (
                <details className="border-t border-line">
                  <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-ink-soft hover:text-ink">
                    {before.length} registered earlier, not back since
                  </summary>
                  <ul className="divide-y divide-line border-t border-line">
                    {before.map((email) => (
                      <li key={email} className="break-words px-5 py-2.5 text-sm text-ink-soft">{email}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          </>
        ) : seen.isError ? (
          <ErrorNote
            message="This didn't load."
            detail={seen.error instanceof Error ? seen.error.message : undefined}
            onRetry={() => void seen.refetch()}
          />
        ) : (
          <SkeletonRows label="Loading who is using the app" rows={3} />
        )}
      </div>
    </section>
  );
}
