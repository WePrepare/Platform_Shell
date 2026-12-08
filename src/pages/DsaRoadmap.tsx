/**
 * `/roadmap` — the DSA route map (M07), inside the shell.
 *
 * The whole of DSA as a route map: topics on routes, every concept inside each, what is covered and where the
 * student is, aligned to the Amrita B.Tech CSE and CSE (AI) syllabi. The map and its rules are M07's
 * (`Roadmap` in @ai/m07); this page owns what the shell owns: where progress is kept and where "Mini interview"
 * goes. Progress lives in this browser for now (there is no backend for it yet), under one key.
 *
 * "Mini interview" is a short M06 interview on the topic (lib/checkpoint.ts). Coming back here reads how it ended
 * and records the score, which with the basic and core concepts done covers the topic and opens the next.
 * "Practise" is not offered: the coding practice sets need questions M05 does not have yet, and a button that
 * opened nothing would be a dead end.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { PageHeader } from "@ai/core";
import {
  EMPTY_PROGRESS,
  INTERVIEW_TO_COVER,
  Roadmap,
  countsOf,
  recordInterview,
  type ProgrammeId,
  type Progress,
  type Stop,
} from "@ai/m07";

import { settle, startCheckpoint, type Outcome } from "../lib/checkpoint";

const PROGRESS_KEY = "ai.dsaProgress";
const PROGRAMME_KEY = "ai.programme";

function load(): Progress {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "null") as Progress | null;
    return saved && saved.concepts && saved.interview ? saved : EMPTY_PROGRESS;
  } catch {
    return EMPTY_PROGRESS;
  }
}

function loadProgramme(): ProgrammeId {
  try {
    return localStorage.getItem(PROGRAMME_KEY) === "aie" ? "aie" : "cse";
  } catch {
    return "cse";
  }
}

export function DsaRoadmap() {
  const navigate = useNavigate();
  const [progress, setProgress] = useState<Progress>(load);
  const [programme, setProgramme] = useState<ProgrammeId>(loadProgramme);

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      /* a private window: the map still works for this visit */
    }
  }, [progress]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const starting = useRef(false);

  /** Reads how a started mini interview ended: on arrival, and whenever the student comes back to this tab. */
  const check = useCallback(async () => {
    const found = await settle();
    if (!found) return;
    setOutcome(found);
    if (found.kind === "ended" && found.score !== undefined) {
      const { stop, score } = found;
      setProgress((current) => recordInterview(current, stop.id, score));
    }
  }, []);
  useEffect(() => {
    void check();
    const onVisible = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [check]);

  const interview = async (stop: Stop) => {
    if (starting.current) return;
    starting.current = true;
    setFailed(null);
    try {
      navigate(`/mock/${await startCheckpoint(stop)}`);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "Try again in a moment.");
    } finally {
      starting.current = false;
    }
  };

  const pickProgramme = (p: ProgrammeId) => {
    setProgramme(p);
    try {
      localStorage.setItem(PROGRAMME_KEY, p);
    } catch {
      /* as above */
    }
  };

  let message: ReactNode = null;
  if (failed) {
    message = `The mini interview could not start. ${failed}`;
  } else if (outcome?.kind === "running") {
    message = (
      <>
        Your {outcome.stop.name} mini interview is still open.{" "}
        <Link className="font-medium text-brand" to={`/mock/${outcome.sessionId}`}>
          Go back to it
        </Link>
        .
      </>
    );
  } else if (outcome?.kind === "ended") {
    const { stop, score, sessionId } = outcome;
    const counts = countsOf(stop, progress);
    const left = counts.required - counts.requiredDone;
    message = (
      <>
        {score === undefined
          ? `Your ${stop.name} mini interview ended before any answer was judged, so nothing changed.`
          : score < INTERVIEW_TO_COVER
            ? `${stop.name} mini interview: ${Math.round(score * 100)}%. You need ${INTERVIEW_TO_COVER * 100}% to cover the topic.`
            : left > 0
              ? `${stop.name} mini interview: ${Math.round(score * 100)}%. Tick off ${left} more basic or core concept${left === 1 ? "" : "s"} to cover the topic.`
              : `${stop.name} mini interview: ${Math.round(score * 100)}%. Topic covered.`}{" "}
        <Link className="font-medium text-brand" to={`/mock/${sessionId}/report`}>
          See the notes
        </Link>
      </>
    );
  }
  const notice = message && (
    <div role="status" className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink">
      <p className="flex-1">{message}</p>
      <button
        type="button"
        aria-label="Dismiss"
        className="text-ink-faint hover:text-ink"
        onClick={() => {
          setFailed(null);
          setOutcome(null);
        }}
      >
        ×
      </button>
    </div>
  );

  return (
    <Roadmap
      notice={notice}
      header={
        <div className="mb-5">
          <PageHeader
            eyebrow="Practise"
            title="DSA roadmap"
            subtitle="Every concept in data structures and algorithms, in the order to learn it, mapped to your syllabus."
          />
        </div>
      }
      progress={progress}
      onChange={(update) => setProgress(update)}
      programme={programme}
      onProgramme={pickProgramme}
      onPractise={() => navigate("/code")}
      onInterview={(stop) => void interview(stop)}
    />
  );
}
