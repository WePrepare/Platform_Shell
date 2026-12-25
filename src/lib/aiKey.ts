/**
 * The student's own Groq key (2026-12-17): read, save, remove. M04 keeps it, encrypted, and hands
 * it only to the modules doing that student's work.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@ai/core";

import { keyNotice, type AiKeyNotice, type AiKeyState } from "./aiKeyState";

const path = (candidate: string) => `/v1/candidates/${candidate}/ai-key`;
const queryKey = (candidate: string) => ["shell", "ai-key", candidate];

/** `null` when this M04 has no such route yet: the panel and the notices then stay away. */
export function useAiKey(candidate: string | null) {
  return useQuery({
    queryKey: queryKey(candidate ?? ""),
    enabled: Boolean(candidate),
    queryFn: async (): Promise<AiKeyState | null> => {
      try {
        return await api.get<AiKeyState>(path(candidate!));
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    staleTime: 30_000,
    retry: 1,
  });
}

/** What to tell this student about their key on Today and before an interview, or null. */
export function useKeyNotice(candidate: string | null): AiKeyNotice | null {
  const key = useAiKey(candidate);
  const testing = useQuery({
    queryKey: ["shell", "testing"],
    queryFn: async () => {
      const answer = await fetch("/auth/me");
      return answer.ok && ((await answer.json()) as { testing?: boolean }).testing === true;
    },
    staleTime: 10 * 60_000,
    retry: false,
  });
  return keyNotice(key.data, testing.data === true);
}

export function useSaveAiKey(candidate: string) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => api.put<AiKeyState>(path(candidate), { key }),
    onSuccess: (state) => queries.setQueryData(queryKey(candidate), state),
    // The key is this mutation's argument, and react-query keeps a finished mutation for five
    // minutes. This one is let go at once.
    gcTime: 0,
  });
}

export function useRemoveAiKey(candidate: string) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: () => api.del<void>(path(candidate)),
    onSuccess: () => queries.invalidateQueries({ queryKey: queryKey(candidate) }),
  });
}

/** The sentence for a save or remove that failed. M04 writes its refusals for the student. */
export function keyProblem(error: unknown): string {
  if (error instanceof ApiError && [403, 422, 503].includes(error.status) && error.detail) return error.detail;
  return "That did not go through. Nothing was changed. Try again in a moment.";
}
