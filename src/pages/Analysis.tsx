/**
 * Platform analysis, for staff: who is using the app and the problems students reported (the team only, 26 Dec), and topics a
 * student has run out of questions on, and what jobs ask for that we hold too few questions on.
 *
 * A student added a business development posting on 26 December and most of what it asked for matched nothing we
 * hold questions on; only that student could see it. The rounds a student practises are still made for the job
 * (M06 writes what the bank lacks), but a question a person has reviewed is what gets a score, so this says which
 * to write next. Counts of public postings, never of a student.
 */
import { useQuery } from "@tanstack/react-query";

import { EmptyState, ErrorNote, PageHeader, SkeletonRows, api, plural, useSession } from "@ai/core";
import { useAskedFor } from "@ai/m02";

import { ENOUGH, bankGaps, usedUpLine, type Gap, type UsedUp } from "../lib/bankGaps";
import type { Place } from "../lib/activity";
import { ProblemReports } from "../ui/ProblemReports";
import { WhosActive } from "../ui/WhosActive";

interface Coverage {
  questions: number;
  concepts: Record<string, { total: number }>;
}

/** Rows shown before the rest are folded. */
const SHOWN = 30;

function Rows({ gaps }: { gaps: Gap[] }) {
  return (
    <ul className="divide-y divide-line">
      {gaps.map((gap) => (
        <li
          key={`${gap.text}-${gap.concept_ids[0] ?? ""}`}
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 px-5 py-3.5 sm:grid-cols-[minmax(0,1fr)_7rem_9rem]"
        >
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink first-letter:uppercase">{gap.text}</p>
            <p className="truncate text-xs text-ink-faint">{gap.roles.join(", ")}</p>
          </div>
          <p className="text-right text-sm text-ink sm:text-left" data-numeric>
            {gap.postings} {plural(gap.postings, "job")}
          </p>
          <p className="col-span-2 text-sm text-ink-soft sm:col-span-1" data-numeric>
            {gap.questions === 0 ? "No questions" : `${gap.questions} ${plural(gap.questions, "question")}`}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Topics where a student has come to the end of our questions, or nearly. Counts only, never who. */
function RunOut() {
  const used = useQuery({
    queryKey: ["m06", "questions-used"],
    queryFn: () => api.get<{ topics: UsedUp[] }>("/v1/interviews/questions-used"),
  });
  const topics = used.data?.topics;
  return (
    <section aria-labelledby="run-out" className="mt-10">
      <h2 id="run-out" className="text-lg font-semibold text-ink">
        More questions needed here
      </h2>
      <p className="mb-4 mt-1 text-sm text-ink-soft">
        Topics where a student has been asked every question we hold, or nearly every one. After that, new ones are
        written for them during the interview, and nobody has checked those.
      </p>
      {used.error ? (
        <ErrorNote
          message="This couldn't be counted just now."
          detail={used.error instanceof Error ? used.error.message : undefined}
          onRetry={() => void used.refetch()}
        />
      ) : !topics ? (
        <SkeletonRows label="Counting the questions students have been asked" rows={3} />
      ) : topics.length === 0 ? (
        <EmptyState title="Nobody has run out">No student has been asked all our questions on any topic.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <UsedUpRows topics={topics.slice(0, SHOWN)} />
          {topics.length > SHOWN && (
            <details className="border-t border-line">
              <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-ink-soft hover:text-ink">
                {topics.length - SHOWN} more
              </summary>
              <UsedUpRows topics={topics.slice(SHOWN)} />
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function UsedUpRows({ topics }: { topics: UsedUp[] }) {
  return (
    <ul className="divide-y divide-line">
      {topics.map((topic) => (
        <li
          key={topic.concept_id}
          className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3.5 text-sm"
        >
          <p className="font-medium text-ink">{topic.name}</p>
          <p className="text-ink-soft" data-numeric>
            {usedUpLine(topic)}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Analysis({ places }: { places: Place[] }) {
  // A college's placement officer opens this page too, and a student's complaint is written to us.
  const team = useSession()?.role === "admin";
  const asked = useAskedFor();
  const bank = useQuery({
    queryKey: ["m05", "bank-coverage"],
    queryFn: () => api.get<Coverage>("/v1/bank/coverage"),
  });
  const failed = asked.error ?? bank.error;
  const gaps = asked.data && bank.data ? bankGaps(asked.data.requirements, bank.data.concepts) : null;
  const none = gaps?.filter((g) => g.questions === 0).length ?? 0;

  return (
    <>
      <PageHeader
        title="Platform analysis"
        subtitle={
          team
            ? "Who is using the app, what students told us is wrong, and where our question bank needs more questions."
            : "Where our question bank needs more questions."
        }
        how={
          <p>
            Every job description added to the platform is read for what it asks. Each of those is matched to the topics
            in our question bank. A requirement is listed when we hold fewer than {ENOUGH} questions on it, so a student
            who practises it often would soon have had them all. They can still practise it: those questions are made
            for the round when it starts, and have notes but no score until a person has written and reviewed some.
          </p>
        }
      />

      {team && <WhosActive places={places} />}
      {team && <ProblemReports />}

      <RunOut />

      <section aria-labelledby="barely" className="mt-10">
        <h2 id="barely" className="mb-4 text-lg font-semibold text-ink">
          What jobs ask for, with too few questions
        </h2>
        {gaps && (
          <dl className="mb-5 flex flex-wrap gap-x-10 gap-y-3">
            {[
              [asked.data!.postings, `${plural(asked.data!.postings, "job description")} read`],
              [none, `${plural(none, "requirement")} with no questions`],
              [gaps.length - none, `with fewer than ${ENOUGH}`],
              [bank.data!.questions, "questions in the bank"],
            ].map(([n, label]) => (
              <div key={label}>
                <dt className="text-2xl font-semibold tracking-tight text-ink" data-numeric>{n}</dt>
                <dd className="text-xs text-ink-faint">{label}</dd>
              </div>
            ))}
          </dl>
        )}
        {failed ? (
          <ErrorNote
            message="This couldn't be counted just now."
            detail={failed instanceof Error ? failed.message : undefined}
            onRetry={() => {
              void asked.refetch();
              void bank.refetch();
            }}
          />
        ) : !gaps ? (
          <SkeletonRows label="Counting what jobs ask for" rows={6} />
        ) : gaps.length === 0 ? (
          <EmptyState title={asked.data!.postings === 0 ? "No job descriptions yet" : "Everything has enough questions"}>
            {asked.data!.postings === 0
              ? "This fills in when students add the jobs they're preparing for."
              : `Everything these jobs ask for has at least ${ENOUGH} questions.`}
          </EmptyState>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <div className="hidden grid-cols-[minmax(0,1fr)_7rem_9rem] gap-x-6 border-b border-line px-5 py-2.5 text-xs font-medium text-ink-faint sm:grid">
              <span>What the job asks for</span>
              <span>Asked by</span>
              <span>We hold</span>
            </div>
            <Rows gaps={gaps.slice(0, SHOWN)} />
            {gaps.length > SHOWN && (
              <details className="border-t border-line">
                <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-ink-soft hover:text-ink">
                  {gaps.length - SHOWN} more
                </summary>
                <Rows gaps={gaps.slice(SHOWN)} />
              </details>
            )}
          </div>
        )}
      </section>
    </>
  );
}
