/**
 * A shelf (24 Dec audit, A56; agreed as a trial): Practise, Progress and Prepare hold the tools that used to fill
 * the rail (twenty-four items, the whole "Prepare" group below the fold at 1280 x 680). One box of hairline rows,
 * each a tool with one line on what it's for and when this browser last opened it; the last two used sit on top.
 * A new module gets a row here instead of growing the rail, and Ctrl+K still reaches every screen.
 */
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { Icon, PageHeader, candidateIdOf, relativeDays, useSession, type IconName } from "@ai/core";

import { readLastUsed, recentFirst } from "../lib/lastUsed";

export interface ShelfTool {
  to: string;
  label: string;
  icon: IconName;
  /** One line on what the tool is for. */
  line: string;
}

function Row({ tool, used }: { tool: ShelfTool; used?: number }) {
  return (
    <li>
      <Link
        to={tool.to}
        className="flex items-center gap-4 border-t border-line px-5 py-4 first:border-t-0 hover:bg-surface-sunken"
      >
        <Icon name={tool.icon} size={18} className="shrink-0 text-ink-soft" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink">{tool.label}</span>
          <span className="mt-0.5 block text-sm text-ink-soft">{tool.line}</span>
        </span>
        <span className="shrink-0 text-xs text-ink-faint">
          {used ? `Last used ${relativeDays(new Date(used).toISOString())}` : "Not opened yet"}
        </span>
        <Icon name="chevronRight" size={16} className="shrink-0 text-ink-faint" />
      </Link>
    </li>
  );
}

export function Shelf({ title, intro, tools }: { title: string; intro: string; tools: ShelfTool[] }) {
  const owner = candidateIdOf(useSession());
  const used = useMemo(() => readLastUsed(owner), [owner]);
  const recent = recentFirst(tools, used).filter((tool) => used[tool.to]).slice(0, 2);
  return (
    <>
      <PageHeader title={title} subtitle={intro} />
      {recent.length > 0 && (
        <section aria-labelledby="shelf-recent" className="mt-6">
          <h2 id="shelf-recent" className="text-xs font-medium text-ink-faint">
            Used lately
          </h2>
          <ul className="panel mt-2 overflow-hidden p-0">
            {recent.map((tool) => (
              <Row key={tool.to} tool={tool} used={used[tool.to]} />
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="shelf-all" className="mt-6">
        <h2 id="shelf-all" className="text-xs font-medium text-ink-faint">
          Everything here
        </h2>
        <ul className="panel mt-2 overflow-hidden p-0">
          {tools.map((tool) => (
            <Row key={tool.to} tool={tool} used={used[tool.to]} />
          ))}
        </ul>
      </section>
    </>
  );
}
