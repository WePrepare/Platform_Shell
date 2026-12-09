/**
 * The series (src/lib/series.ts): that the list is the plan's 47, that nothing
 * is shown as a video unless there is one, and that the feed opens on it.
 *
 *   npm test
 */
import { EPISODES, SEASONS, STATUS_LABEL, feed } from "../src/lib/series.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

check("47 verified episodes (Series_System_Design_IRL.md)", EPISODES.length, 47);
check("ids are unique", new Set(EPISODES.map((e) => e.id)).size, 47);
check("per season", SEASONS.map((s) => EPISODES.filter((e) => e.season === s.n).length), [7, 7, 6, 9, 9, 5, 4]);
check("only one finished video", EPISODES.filter((e) => e.status === "video").map((e) => e.id), ["S1E05"]);
check("only a finished video has a file", EPISODES.filter((e) => e.video).map((e) => e.id), ["S1E05"]);
check("one script-only episode", EPISODES.filter((e) => e.status === "script").map((e) => e.id), ["S1E01"]);
check("every episode names its source", EPISODES.every((e) => e.source.length > 0), true);
check("the feed opens on the video", feed()[0]?.id, "S1E05");
check("the feed keeps every episode once", feed().length, 47);
check("then the series in order", feed().slice(1, 4).map((e) => e.id), ["S1E01", "S1E02", "S1E03"]);
check("a plain label for each status", Object.keys(STATUS_LABEL).sort(), ["planned", "script", "video"]);
