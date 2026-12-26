/** The problems students reported from Help, for the team (26 Dec 2026): read one, fix it, mark it fixed. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { ErrorNote, SkeletonRows, api, relativeDays } from "@ai/core";

import { PROBLEM_REPORTS, browserName, byState, type ProblemReport } from "../lib/problemReports";

const KEY = ["problem-reports"];

function Row({ report, busy, onMark }: { report: ProblemReport; busy: boolean; onMark: () => void }) {
  const about = [report.page && `On ${report.page}`, browserName(report.browser), report.email].filter(Boolean);
  return (
    <li className="flex flex-wrap items-start gap-x-6 gap-y-3 px-5 py-4">
      <div className="min-w-0 flex-1 basis-80">
        <p className="text-xs text-ink-faint">
          {report.kind} · {relativeDays(report.at)}
        </p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">{report.what}</p>
        {about.length > 0 && <p className="mt-1.5 break-words text-xs text-ink-faint">{about.join(" · ")}</p>}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onMark}
        className="h-9 shrink-0 rounded-lg border border-line bg-surface px-3.5 text-sm font-medium text-ink hover:border-line-strong disabled:opacity-50"
      >
        {report.fixed_at ? "Open again" : "Mark as fixed"}
      </button>
    </li>
  );
}

export function ProblemReports() {
  const client = useQueryClient();
  const reports = useQuery({
    queryKey: KEY,
    queryFn: () => api.get<{ reports: ProblemReport[] }>(PROBLEM_REPORTS).then((r) => r.reports),
  });
  const mark = useMutation({
    mutationFn: (r: ProblemReport) => api.post(`${PROBLEM_REPORTS}/${r.id}`, { fixed: !r.fixed_at }),
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const { open, fixed } = byState(reports.data ?? []);
  const rows = (list: ProblemReport[]) => (
    <ul className="divide-y divide-line">
      {list.map((r) => (
        <Row key={r.id} report={r} busy={mark.isPending} onMark={() => mark.mutate(r)} />
      ))}
    </ul>
  );

  return (
    <section aria-labelledby="reported" className="mt-8">
      <h2 id="reported" className="text-lg font-semibold text-ink">
        Reported by students
      </h2>
      <p className="mt-1 text-sm text-ink-soft">
        What they sent from Help. A mark they disagree with is in{" "}
        <Link to="/disputes" className="font-medium text-brand underline-offset-4 hover:underline">
          Disputes
        </Link>
        , and a question they flagged in an interview is in{" "}
        <Link to="/questions/review" className="font-medium text-brand underline-offset-4 hover:underline">
          Question review
        </Link>
        .
      </p>
      {mark.isError && (
        <p role="alert" className="mt-3 text-sm text-ink">
          That wasn't saved. Try again.
        </p>
      )}
      <div className="mt-4">
        {reports.isError ? (
          <ErrorNote
            message="The reports didn't load."
            detail={reports.error instanceof Error ? reports.error.message : undefined}
            onRetry={() => void reports.refetch()}
          />
        ) : !reports.data ? (
          <SkeletonRows label="Loading what students reported" rows={3} />
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            {open.length > 0 ? (
              rows(open)
            ) : (
              <p className="px-5 py-4 text-sm text-ink-soft">
                {fixed.length > 0 ? "Nothing is waiting. Everything reported is marked as fixed." : "Nobody has reported a problem yet."}
              </p>
            )}
            {fixed.length > 0 && (
              <details className="border-t border-line">
                <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-ink-soft hover:text-ink">{fixed.length} fixed</summary>
                {rows(fixed)}
              </details>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
