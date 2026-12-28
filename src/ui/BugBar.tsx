/**
 * The red bar across the top of every page but the landing page, where it is a corner
 * pill: "Found a bug? Report it here" (the owner, 27 Dec 2026: not everyone
 * looks in the account menu, where Help is). Help keeps its own form; this is the second way in.
 *
 * It opens on the page itself, so a report can be sent in the middle of an interview without leaving it, and it
 * says which page it was. It is there signed out and when the app has crashed, which is when it is needed most.
 * Everything else that sticks to the top sits below it by `--bug-bar` (theme.css).
 *
 * It is always there: a student cannot close it. To take it off every page, set SHOW_BUG_BAR to false: the page takes
 * the space back, and Help keeps its form.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { Icon } from "@ai/core";

import { ReportForm } from "./ReportForm";

const SHOW_BUG_BAR: boolean = true;

export function BugBar() {
  const { pathname } = useLocation();
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-no-bug-bar", !SHOW_BUG_BAR);
  }, []);

  if (!SHOW_BUG_BAR) return null;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          box.current?.showModal();
        }}
        className="bug-bar sticky top-0 z-40 flex w-full items-center justify-center gap-2 px-4 text-sm text-white print:hidden"
      >
        <Icon name="alert" size={16} className="shrink-0" />
        <span className="bug-bar-words">
          Found a bug? <span className="font-semibold underline underline-offset-4">Report it here</span>
          <span className="hidden sm:inline">. It goes straight to the developers.</span>
        </span>
        <span className="bug-pill-words">Report a bug</span>
      </button>
      <dialog
        ref={box}
        role="dialog"
        aria-labelledby="bug-title"
        onClose={() => setOpen(false)}
        // A click on the dimmed page closes it; the panel's own clicks stop below.
        onClick={() => box.current?.close()}
        // A room's single keys (M for the mic, H for a hint) are not for someone writing a report.
        onKeyDown={(event) => event.stopPropagation()}
        className="m-auto w-[calc(100%-2rem)] max-w-md bg-transparent p-0 backdrop:bg-black/45"
      >
        {open && (
          <div className="panel p-5 text-left shadow-raised" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-2">
              <h2 id="bug-title" className="flex-1 text-base font-semibold text-ink">
                Report a bug
              </h2>
              <button
                type="button"
                onClick={() => box.current?.close()}
                aria-label="Close"
                className="grid h-8 w-8 place-items-center rounded-md text-ink-faint hover:bg-surface-sunken hover:text-ink"
              >
                <Icon name="close" size={15} />
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink-faint">
              The developers get what you write, the page you're on, your browser and your email so we can write back.
            </p>
            <ReportForm page={pathname} autoFocus />
          </div>
        )}
      </dialog>
    </>
  );
}
