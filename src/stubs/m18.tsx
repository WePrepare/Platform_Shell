/**
 * M18 (Integrity) until its UI is checked out beside this repo, so a clone without it still starts.
 * `vite.config.ts` and `tsconfig.json` fall back to this.
 */
import { Route } from "react-router-dom";

import { NotBuilt } from "../pages/NotBuilt";

export const IntegritySession = undefined;

export const m18Routes = (
  <Route
    path="/integrity/*"
    element={<NotBuilt name="Integrity check" blurb="This is where you see what a proctored test would notice." />}
  />
);
