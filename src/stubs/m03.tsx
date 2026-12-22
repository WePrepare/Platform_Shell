/**
 * M03 (GitHub Analyzer) until its UI is in its repo.
 *
 * `vite.config.ts` and `tsconfig.json` fall back to this when
 * `GitHub_Analyzer/Frontend/frontend_M03_GitHub_Analyzer` is not checked out, so
 * a clone without it still starts, and "GitHub projects" says it is on its way
 * instead of taking the whole shell down on an unresolved import.
 */
import { useMutation } from "@tanstack/react-query";
import { Route } from "react-router-dom";

import { NotBuilt } from "../pages/NotBuilt";

export const m03Routes = (
  <Route
    path="/github/*"
    element={
      <NotBuilt
        name="GitHub projects"
        blurb="This is where the projects on your resume are read from your GitHub."
      />
    }
  />
);

/** The welcome links coding handles and a repo through M03 (2026-12-22). Without the module there is
 *  nothing to send them to: the calls fail quietly, as they would with M03 down. */

const absent = () => Promise.reject(new Error("GitHub projects isn't installed here."));

export function useLinkProfiles() {
  return useMutation({ mutationFn: (_handles: Partial<Record<string, string>>) => absent() });
}

export function useSubmitRepo() {
  return useMutation({ mutationFn: (_target: string) => absent() });
}
