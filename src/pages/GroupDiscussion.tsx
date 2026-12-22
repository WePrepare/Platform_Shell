/**
 * `/gd` — M14's group discussion, inside the shell (wrap-up Day 4).
 *
 * GD Arena is a Next.js app with its own backend, so unlike the Vite modules
 * it cannot be mounted from source. It is framed instead, on its reserved port
 * (PORTS.txt: 5214 web, 8114 API), and told who the student is: its
 * `/platform` page trades the shell's development identity for GD's own
 * tokens, the same `X-Candidate-Id` every backend here already honours under
 * `AI_AUTH_MODE=dev`. Inside the frame GD drops its own brand and sign-out.
 *
 * Its results reach the skill graph from GD's backend (M04 observations,
 * `gd_contribution`), so a practised discussion shows on /skills as evidence.
 */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { EmptyState, PageHeader, SkeletonRows, candidateIdOf, useSession } from "@ai/core";
import { useProfile } from "@ai/m04";

/** GD's web app. Read from env, like every other address here. */
const GD_WEB = import.meta.env.VITE_GD_WEB_URL?.trim() || (import.meta.env.DEV ? "http://localhost:5214" : "");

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

export function GroupDiscussion() {
  const session = useSession();
  const candidate = candidateIdOf(session);
  const profile = useProfile(candidate);
  const { health, web, offline } = useGroupDiscussionStatus();

  if (!candidate) return null; // staff are routed to the student-only notice
  if (health.isLoading || web.isLoading || profile.isLoading) {
    return <SkeletonRows label="Opening group discussion" rows={2} className="mx-auto mt-10 max-w-xl" />;
  }
  if (offline) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <PageHeader
          title="Group discussion"
          subtitle="Three to five AI participants and one topic: practise being heard, building on others and closing well."
        />
        <EmptyState
          icon="users"
          title="Group discussion is offline right now"
          action={
            <Link
              to="/mock"
              className="inline-flex h-9 items-center rounded-lg border border-line bg-surface px-4 text-sm text-ink hover:border-line-strong"
            >
              Practise an interview meanwhile
            </Link>
          }
        >
          <p>{GD_WEB ? "The discussion service isn't answering. Try again later." : "Group discussion isn't open on this site."}</p>
        </EmptyState>
      </div>
    );
  }

  const params = new URLSearchParams({
    candidate,
    name: profile.data?.display_name || session?.name || "",
  });
  return (
    <iframe
      key={candidate}
      title="Group discussion"
      src={`${GD_WEB}/platform?${params}`}
      // The panel listens and speaks: the frame needs the microphone and
      // autoplay, which a cross-origin frame only gets when asked for.
      allow="microphone; autoplay; clipboard-write"
      className="-mt-2 block h-[calc(100dvh-8.5rem)] min-h-[36rem] w-full rounded-xl border border-line bg-surface md:-mt-4"
    />
  );
}
