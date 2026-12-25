/**
 * What a student is told about their own Groq key (2026-12-17).
 *
 * The two that matter: a student is never told to add a key the platform does not need, and a key
 * that has run out for the day is not called broken. Run under plain node (the module has no imports).
 *
 *   npm test
 */
import { cleanKey, keyNotice, keyStep, roomKeyLabel, type AiKeyState } from "../src/lib/aiKeyState.ts";

const check = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${JSON.stringify(got)}${ok ? "" : " want " + JSON.stringify(want)}`);
  if (!ok) process.exitCode = 1;
};

const state = (over: Partial<AiKeyState>): AiKeyState => ({
  provider: "groq",
  saved: true,
  last4: "wxyz",
  saved_at: "2026-12-17T10:00:00",
  problem: "",
  problem_at: null,
  required: true,
  ...over,
});

check("not known yet, nothing said", keyNotice(undefined), null);
check("no such route, nothing said", keyNotice(null), null);
check("a working key, nothing said", keyNotice(state({})), null);
check("no key, and it is needed", keyNotice(state({ saved: false }))?.tone, "stop");
check("a keyless student knows where to go", keyNotice(state({ saved: false }))?.body.includes("Settings"), true);
check("no key, and the platform has its own", keyNotice(state({ saved: false, required: false })), null);
check("a tester without a key is asked for one, and not stopped", keyNotice(state({ saved: false, required: false }), true)?.tone, "wait");
check("a tester with a working key is told nothing", keyNotice(state({ required: false }), true), null);
check("a refused key stops, even where the platform has its own", keyNotice(state({ problem: "invalid", required: false }))?.tone, "stop");
check("a used-up day only waits", keyNotice(state({ problem: "day_limit" }))?.tone, "wait");
check("live room names the missing key and destination", roomKeyLabel(state({ saved: false })),
  "AI features need your free Groq key · Settings");
check("no room reminder for a working key", roomKeyLabel(state({})), null);
check("no room reminder when optional", roomKeyLabel(state({ saved: false, required: false })), null);

check("Today's button asks for a missing key when it is needed", keyStep(state({ saved: false }))?.cta, "Add my key");
check("and for a new one when Groq refused it", keyStep(state({ problem: "invalid" }))?.cta, "Replace my key");
check("a used-up day leaves Today's next step alone", keyStep(state({ problem: "day_limit" })), null);
check("so does a working key", keyStep(state({})), null);
check("and a key nobody needs", keyStep(state({ saved: false, required: false })), null);
check("and one not known yet", keyStep(undefined), null);

check("spaces and line breaks go", cleanKey("  gsk_ab\ncd \t"), "gsk_abcd");
check("quotes around it go", cleanKey('"gsk_abcd"'), "gsk_abcd");
check("nothing pasted is nothing", cleanKey("  \n"), "");
