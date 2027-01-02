"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, Pager, ToneBadge, humanize } from "@/components/ui-kit";
import { apiError, marketingOsApi, type TeamMember, type TeamRun, type TeamRunStep } from "@/lib/api/marketing-os";

/** Where a piece of work came from (marketflow-api triggered_by "team:<source>"). */
const SOURCE: Record<string, string> = {
  portal: "You asked here",
  whatsapp: "You asked on WhatsApp",
  planner: "Weekly content plan",
  script: "Video script",
  ideas: "Ideas of the day",
};

/** What a specialist looked up, in the owner's words. */
const TOOL: Record<string, string> = {
  get_results: "your live figures",
  get_campaign_insights: "your campaign results",
  get_product: "product details",
  kb_search: "your facts and answers",
  web_search: "the web",
  check_integrations: "your connected accounts",
  market_research: "what competitors keep running",
};

const when = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function Step({ step, name }: { step: TeamRunStep; name: string }) {
  const tools = (step.tools ?? []).map((t) => TOOL[t] ?? humanize(t).toLowerCase());
  return (
    <li className="text-sm">
      <span className="font-medium">{name}</span>
      {step.task && <span className="break-words">: {step.task}</span>}
      {tools.length > 0 && <p className="text-xs text-muted-foreground">Looked at {tools.join(", ")}</p>}
      {step.error && <p className="text-xs text-warning">Did not finish: {step.error}</p>}
    </li>
  );
}

function Run({ run, names }: { run: TeamRun; names: Map<string, string> }) {
  const source = run.triggered_by.replace(/^team:/, "");
  const { steps = [], notes, plays } = run.trace ?? {};
  return (
    <li className="rounded-xl border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{SOURCE[source] ?? "Team work"}</span>
        {run.status === "failed" && <ToneBadge tone="danger">Not finished</ToneBadge>}
        <time dateTime={run.started_at} className="ml-auto text-xs text-muted-foreground">
          {when.format(new Date(run.started_at))}
        </time>
      </div>
      {run.trigger_payload?.request && <p className="mt-1 text-sm break-words text-muted-foreground">{run.trigger_payload.request}</p>}
      <ul className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <Step key={`${s.member}-${i}`} step={s} name={names.get(s.member) ?? humanize(s.member)} />
        ))}
      </ul>
      {!!plays?.length && <p className="mt-2 text-xs text-muted-foreground">Follows an idea from your market research.</p>}
      {!!notes?.length && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer font-medium">
            {notes.length === 1 ? "1 remark" : `${notes.length} remarks`} from the review
          </summary>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** What the marketing team worked on, newest first: who took part and what they looked at. */
export function TeamWork({ orgSlug, members }: { orgSlug: string; members: TeamMember[] }) {
  const [page, setPage] = useState(1);
  const runs = useQuery({
    queryKey: ["os-team-runs", orgSlug, page],
    queryFn: () => marketingOsApi.teamRuns(page),
    placeholderData: keepPreviousData,
  });
  if (runs.isLoading) return <Skeleton className="h-40 rounded-xl" />;
  if (runs.error) return <ErrorState message={apiError(runs.error, "Could not load the team's work")} onRetry={() => void runs.refetch()} />;
  const list = runs.data?.data ?? [];
  if (list.length === 0) {
    return <EmptyState title="Nothing yet" description="Ask your Marketing Manager for something. Who worked on it, and from which figures, then shows here." />;
  }
  const names = new Map(members.map((m) => [m.key, m.name]));
  return (
    <>
      <ul className="space-y-3">
        {list.map((r) => (
          <Run key={r.id} run={r} names={names} />
        ))}
      </ul>
      <Pager page={page} limit={runs.data?.limit ?? 20} total={runs.data?.total ?? 0} onPage={setPage} />
    </>
  );
}
