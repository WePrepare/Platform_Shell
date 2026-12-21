/**
 * The "Early preview" note (21 Dec 2026, the junior test): one calm line on the sign-in page and on
 * Today that says what is still being built. Its words come from the build (VITE_PREVIEW_NOTE), so
 * new words are a rebuild, not a code change; empty means no note at all.
 */
import { Icon } from "@ai/core";

const NOTE = ((import.meta.env.VITE_PREVIEW_NOTE as string | undefined) ?? "").trim();
// The first sentence leads ("Early preview."); the rest follows in the softer ink.
const [LEAD = "", ...REST] = NOTE.split(/(?<=[.!?])\s+/);

export function PreviewNote({ className = "" }: { className?: string }) {
  if (!NOTE) return null;
  return (
    <p role="note" className={`flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm leading-relaxed text-ink-soft ${className}`}>
      <Icon name="info" size={16} className="mt-0.5 shrink-0 text-brand" />
      <span>
        <span className="font-medium text-ink">{LEAD}</span>
        {REST.length > 0 && ` ${REST.join(" ")}`}
      </span>
    </p>
  );
}
