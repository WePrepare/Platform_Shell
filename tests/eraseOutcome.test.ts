/**
 * How "Delete everything" reads each module's answer (2026-12-11).
 *
 * The one that matters: a 404 is NOT "nothing to delete". A module with nothing on the student
 * answers 200 or 204, so a 404 is a module with no erase route yet, and must never be reported as
 * done. Run under plain node (the module has no imports).
 *
 *   npm test
 */
import { confirmedDeletion, failureLines, stateOfError, worthRetrying } from "../src/lib/eraseOutcome.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const http = (status: number) => Object.assign(new Error(`${status}`), { status });

check("403 is refused", stateOfError(http(403)), "refused");
check("401 is refused", stateOfError(http(401)), "refused");
check("404 is unsupported, not done", stateOfError(http(404)), "unsupported");
check("500 is unreachable", stateOfError(http(500)), "unreachable");
check("503 is unreachable", stateOfError(http(503)), "unreachable");
check("408 is unreachable", stateOfError(http(408)), "unreachable");
check("a network failure (no status) is unreachable", stateOfError(new TypeError("Failed to fetch")), "unreachable");
check("null is unreachable", stateOfError(null), "unreachable");

check("only unreachable is retried", ["done", "refused", "unsupported", "unreachable"].map((s) => worthRetrying(s as never)), [
  false,
  false,
  false,
  true,
]);

check("nothing failed, nothing said", failureLines([{ label: "Marks", state: "done" }]), []);
check("only confirmed data is named", confirmedDeletion([
  { label: "Reports", state: "done" },
  { label: "Resumes", state: "unreachable" },
  { label: "Skill graph and profile", state: "done" },
]), "Deletion confirmed for reports, skill graph and profile.");
check("no false success", confirmedDeletion([{ label: "Marks", state: "unsupported" }]), "No deletion was confirmed.");
check(
  "failures grouped by kind, unreachable first, labels lower-cased",
  failureLines([
    { label: "Resumes", state: "unsupported" },
    { label: "Marks", state: "unreachable" },
    { label: "Kept recordings", state: "unreachable" },
    { label: "Goals", state: "done" },
    { label: "Reports", state: "refused" },
  ]),
  ["Could not be reached: marks, kept recordings.", "Not ready to delete this yet: resumes.", "Refused the request: reports."],
);
check("a name keeps its capitals", confirmedDeletion([
  { label: "Rovix", state: "done" },
  { label: "AI research: saved points", state: "done" },
  { label: "GitHub: repositories we read", state: "done" },
]), "Deletion confirmed for Rovix, AI research: saved points, GitHub: repositories we read.");
