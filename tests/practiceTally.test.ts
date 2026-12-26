/**
 * What a student has practised, by kind (src/lib/practiceTally.ts), and what jobs ask for that the bank barely
 * covers (src/lib/bankGaps.ts): counts of things that happened, and never a 0 for something that wasn't read.
 *
 *   npm test        (Node 22+ runs TypeScript directly)
 */
import { bankGaps, ENOUGH, usedUpLine } from "../src/lib/bankGaps.ts";
import { aptitudeDone, drillsDone, interviewTally, jobForDrive, vivasDone } from "../src/lib/practiceTally.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const done = (kind: string, round_title?: string, answers = 3) => ({
  kind, round_title, answers, status: "ended", started_at: "2026-12-26T10:00:00Z",
});
check(
  "interviews by kind, the most practised first; one only opened is not counted",
  interviewTally([done("mock", "HR round"), done("mock"), done("mock", "HR round"), done("drill"), done("mock", "Role play", 0)]).map((r) => [r.label, r.count]),
  [["HR round", 2], ["Mock interview", 1], ["Resume line drill", 1]],
);
check("nothing practised, nothing listed", interviewTally([]), []);
check("a set still open is not done", aptitudeDone([{ status: "open" }, { status: "done" }, { status: "abandoned" }]), 2);
check("every go at every drill", drillsDone({ path: [{ drills: [{ attempts: 2 }, { attempts: 0 }] }, { drills: [{ attempts: 1 }] }] }), 3);
check("coaching switched off has no path", drillsDone({}), 0);
check("a viva with nothing answered is not one", vivasDone([{ answered: 0 }, { answered: 4 }]), 1);

const jobs = [{ company_name: "Learnly", id: 2 }, { company_name: "Learnly", id: 1 }, { company_name: "TCS", id: 3 }, { company_name: "", id: 4 }];
check("the newest job saved for the drive's company", jobForDrive({ label: "Learnly campus drive" }, jobs)?.id, 2);
check("whatever its case and marks", jobForDrive({ label: "T.C.S / tcs, Ninja" }, jobs)?.id, 3);
check("not a word it is only part of", jobForDrive({ label: "Learnlyst" }, jobs), null);
check("no company, no match", jobForDrive({ label: "Zomato" }, jobs), null);

const need = (text: string, postings: number, ids: string[] = [], measured_by = ["technical"]) => ({ text, postings, concept_ids: ids, measured_by, roles: [] });
const held = { a: { total: 44 }, b: { total: 13 }, sql: { total: 50 } };
check(
  "fewer than fifty questions, the most asked for first",
  bankGaps([need("SQL", 9, ["sql"]), need("Pitching", 1, ["b"]), need("Cold calling", 6), need("CRM", 6), need("Closing", 6, ["a"])], held).map((g) => [g.text, g.postings, g.questions]),
  [["Cold calling", 6, 0], ["CRM", 6, 0], ["Closing", 6, 44], ["Pitching", 1, 13]],
);
check("a whole subject counts all its topics", bankGaps([need("DBMS", 2, ["a", "b"])], held), []);
check("a topic named twice is counted once", bankGaps([need("Pitching", 1, ["b", "b"])], held)[0]?.questions, 13);
check("what no question could test is not a gap", bankGaps([need("Go-getter attitude", 5, [], [])], held), []);
check("enough on a topic", ENOUGH, 50);
const topic = { concept_id: "docker", name: "Docker", questions: 53, finished: 0, nearly: 0, most: 0 };
check("one student has finished a topic", usedUpLine({ ...topic, finished: 1, most: 53 }), "1 student has been asked all 53");
check("several have", usedUpLine({ ...topic, finished: 3, nearly: 2, most: 53 }), "3 students have been asked all 53");
check("one is close", usedUpLine({ ...topic, nearly: 1, most: 45 }), "1 student has been asked 45 of 53");
check("several are close", usedUpLine({ ...topic, nearly: 2, most: 47 }), "2 students have been asked nearly all, the most 47 of 53");
