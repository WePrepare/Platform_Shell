/**
 * `/gd` — M14's group discussion, inside the shell (wrap-up Day 4).
 *
 * GD Arena is a Next.js app with its own backend, so unlike the Vite modules
 * it cannot be mounted from source. It is framed instead, on its reserved port
 * (PORTS.txt: 5214 web, 8114 API), and told who the student is: this page asks
 * GD to sign them in, through the shell's own server, which says who is asking
 * (signed, where the site is deployed). GD's tokens go to the frame after the
 * `#` of its address, which a browser never sends to a server. The frame cannot
 * name the student itself: GD has a public address, and would then have to
 * believe anybody. Inside the frame GD drops its own brand and sign-out.
 *
 * Its results reach the skill graph from GD's backend (M04 observations,
 * `gd_contribution`), so a practised discussion shows on /skills as evidence.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { EmptyState, PageHeader, SkeletonRows, candidateIdOf, sessionHeaders, useSession } from "@ai/core";
import { useSavedJobs } from "@ai/m02";
import { useProfile } from "@ai/m04";

import { GD_WEB } from "../lib/gd";

/**
 * Whether GD is answering: its backend and its web app. The page asks it to choose between the offline notice and
 * the frame; the shell's frame asks it to decide whether `/gd` is a room (no menu) or a page that needs its menu.
 * One cache entry each, so both asking costs one request. `enabled` is false anywhere but `/gd`.
 */
export function useGroupDiscussionStatus(enabled = true) {
  // Any answer means it is running; `degraded` is GD's word for "no Redis",
  // which its no-Docker mode runs without.
  const health = useQuery({
    queryKey: ["shell", "m14", "health"],
    queryFn: async () => {
      const response = await fetch("/sys/m14/health");
      if (!response.ok) throw new Error(`${response.status}`);
      return response.json() as Promise<{ status: string }>;
    },
    retry: false,
    staleTime: 10_000,
    enabled: enabled && Boolean(GD_WEB),
  });
  // GD's backend can be up while its web app is not (2026-12-10: the frame then showed a loading cloud for
  // good). A cross-origin request without CORS still tells us whether anything answers on that port.
  const web = useQuery({
    queryKey: ["shell", "m14", "web"],
    queryFn: () => fetch(GD_WEB, { mode: "no-cors", signal: AbortSignal.timeout(6000) }).then(() => true),
    retry: false,
    staleTime: 10_000,
    enabled: enabled && Boolean(GD_WEB),
  });
  return { health, web, offline: !GD_WEB || health.isError || web.isError };
}

/** GD's own tokens for the signed-in student. The name is URI-encoded: a header is Latin-1. */
function useGroupDiscussionSignIn(candidate: string | null, name: string, enabled: boolean) {
  return useQuery({
    queryKey: ["shell", "m14", "sign-in", candidate],
    queryFn: async () => {
      const response = await fetch("/sys/m14/api/v1/auth/platform", {
        method: "POST",
        headers: { ...sessionHeaders(), "X-Display-Name": encodeURIComponent(name) },
      });
      if (!response.ok) throw new Error(`${response.status}`);
      return response.json() as Promise<{ access_token: string; refresh_token: string }>;
    },
    retry: false,
    // Once per visit: new tokens would reload the frame in the middle of a discussion.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    enabled: enabled && Boolean(candidate),
  });
}

export function GroupDiscussion() {
  const session = useSession();
  const candidate = candidateIdOf(session);
  const profile = useProfile(candidate);
  const { health, web, offline } = useGroupDiscussionStatus();
  const jobs = useSavedJobs(offline ? (candidate ?? undefined) : undefined);

  const waiting = health.isLoading || web.isLoading || profile.isLoading;
  const name = profile.data?.display_name || session?.name || "";
  const signIn = useGroupDiscussionSignIn(candidate, name, !waiting && !offline);

  if (!candidate) return null; // staff are routed to the student-only notice
  if (waiting || signIn.isLoading) {
    return <SkeletonRows label="Opening group discussion" rows={2} className="mx-auto mt-10 max-w-xl" />;
  }
  if (offline || !signIn.data) {
    // Each saved job has a group discussion round of its own (M06, 26 Dec), so this page is not a dead end.
    const job = jobs.data?.[0];
    return (
      <div className="mx-auto w-full max-w-3xl">
        <PageHeader
          title="Group discussion"
          subtitle="Three to five AI participants and one topic: practise being heard, building on others and closing well."
        />
        <EmptyState
          icon="users"
          title={GD_WEB ? "The live discussion room is offline right now" : "The live discussion room is not open here yet"}
          action={
            <Link
              to={job ? `/mock/for/${job.jd_id}` : "/jd"}
              className="inline-flex h-9 items-center rounded-lg border border-line bg-surface px-4 text-sm text-ink hover:border-line-strong"
            >
              {job ? `Practise one for ${job.company_name}` : "Add a job description"}
            </Link>
          }
        >
          <p>
            You can still practise. Every job description you save has a group discussion round: one topic, three
            people with different views, and you speak in turns.
          </p>
        </EmptyState>
      </div>
    );
  }

  const tokens = new URLSearchParams({
    access_token: signIn.data.access_token,
    refresh_token: signIn.data.refresh_token,
  });
  return (
    <iframe
      key={candidate}
      title="Group discussion"
      src={`${GD_WEB}/platform#${tokens}`}
      // The panel listens and speaks: the frame needs the microphone and
      // autoplay, which a cross-origin frame only gets when asked for.
      allow="microphone; autoplay; clipboard-write"
      className="-mt-2 block h-[calc(100dvh-8.5rem-var(--bug-bar))] min-h-[36rem] w-full rounded-xl border border-line bg-surface md:-mt-4"
    />
  );
}
