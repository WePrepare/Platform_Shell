/**
 * One line that says an interview will not run, and why, before the student starts one: no key yet
 * when the platform needs theirs, a key Groq stopped accepting, or today's free allowance used up.
 * Nothing at all otherwise (2026-12-17).
 */
import { Link } from "react-router-dom";
import { Icon } from "@ai/core";

import { useAiKey } from "../lib/aiKey";
import { keyNotice, roomKeyLabel } from "../lib/aiKeyState";

/** Keep the interview open and the answer controls in place. */
export function RoomKeyLink({ candidate }: { candidate: string | null }) {
  const key = useAiKey(candidate);
  const label = roomKeyLabel(key.data);
  if (!label) return null;
  return (
    <Link
      to="/settings#ai-key"
      target="_blank"
      rel="noopener"
      className="hidden rounded-lg border border-reported-line bg-reported-soft px-3 py-1.5 text-sm text-ink lg:flex"
    >
      {label}<span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}

export function AiKeyNotice({ candidate, className = "" }: { candidate: string | null; className?: string }) {
  const key = useAiKey(candidate);
  const notice = keyNotice(key.data);
  if (!notice) return null;
  return (
    <Link
      to="/settings#ai-key"
      className={`flex items-center gap-3 rounded-xl border border-reported-line bg-reported-soft px-4 py-3 text-sm text-ink hover:border-reported ${className}`}
    >
      <Icon name={notice.tone === "stop" ? "alert" : "clock"} size={17} className="shrink-0 text-reported" />
      <span className="flex-1">
        <span className="font-medium">{notice.title}.</span> <span className="text-ink-soft">{notice.body}</span>
      </span>
      <Icon name="arrowRight" size={15} />
    </Link>
  );
}
