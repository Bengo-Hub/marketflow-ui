"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { customAgentsApi, type AgentProposal } from "@/lib/api/custom-agents";
import { apiError } from "@/lib/api/marketing-os";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Plain names of what each proposal asks for. */
export const PROPOSAL_LABEL: Record<string, string> = {
  generate_ad_brief: "Make an ad brief",
  generate_script: "Write a video script",
  render_creative: "Render a video",
  schedule_publish: "Post an ad",
  launch_campaign: "Launch a campaign",
  pause_campaign: "Pause a campaign",
  content_calendar: "Next week's content calendar",
};

/** What pressing Approve does, said before the press. */
export function approveHint(tool: string): string {
  switch (tool) {
    case "generate_ad_brief":
      return "Approve makes the brief in the Studio. It is free.";
    case "generate_script":
      return "Approve writes the script, which uses AI credits. It waits in the Studio for your review.";
    case "pause_campaign":
      return "Approve pauses the campaign.";
    case "content_calendar":
      return "Approve sends the ad ideas to your ad autopilot as drafts. Each draft waits for your approval too.";
    default:
      return "Approve opens the right screen, where you check the details and finish it. Nothing is spent before that.";
  }
}

interface CalendarItem {
  day?: string;
  platform?: string;
  format?: string;
  hook?: string;
  cta?: string;
  offering?: string;
  ad_candidate?: boolean;
}

function CalendarPreview({ args }: { args: Record<string, unknown> }) {
  const cal = (args.calendar ?? {}) as { items?: CalendarItem[] };
  const items = Array.isArray(cal.items) ? cal.items : [];
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1 text-xs">
      {items.slice(0, 14).map((it, i) => (
        <li key={i} className="flex flex-wrap gap-x-2">
          <span className="font-medium">{it.day}</span>
          <span className="text-muted-foreground">{[it.platform, it.format].filter(Boolean).join(", ")}</span>
          <span>{it.hook}</span>
          {it.ad_candidate && <Badge variant="secondary" className="text-[10px]">Ad idea</Badge>}
        </li>
      ))}
    </ul>
  );
}

function ProposalRow({ p, orgSlug }: { p: AgentProposal; orgSlug: string }) {
  const qc = useQueryClient();
  const decide = useMutation({
    mutationFn: (approve: boolean) =>
      approve ? customAgentsApi.approveProposal(p.id) : customAgentsApi.dismissProposal(p.id),
    onSuccess: (res, approve) => {
      qc.invalidateQueries({ queryKey: ["agent-proposals"] });
      const out = res.data;
      if (!approve) {
        toast.success("Dismissed");
      } else if (out.status === "failed") {
        toast.error(out.result?.message ?? "It could not be done");
      } else {
        toast.success(out.result?.message ?? "Approved");
      }
    },
    onError: (e) => toast.error(apiError(e, "Could not save your decision")),
  });
  const done = decide.data?.data;
  const openPath = done?.result?.open_path;
  return (
    <div className="rounded-lg border px-3 py-2 space-y-2" data-testid="proposal">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">{PROPOSAL_LABEL[p.tool] ?? p.tool}</p>
          <p className="text-xs text-muted-foreground">
            {p.summary}. From {p.agent_name}, {formatDistanceToNow(new Date(p.created_at), { addSuffix: true })}.
          </p>
          {p.reason && <p className="text-xs mt-1">Why: {p.reason}</p>}
        </div>
      </div>
      {p.tool === "content_calendar" && <CalendarPreview args={p.args} />}
      {done ? (
        <div className="flex items-center gap-2 text-xs">
          <span>{done.result?.message ?? "Done"}</span>
          {openPath && (
            <Link href={`/${orgSlug}${openPath}`} className="underline underline-offset-2">Open</Link>
          )}
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{approveHint(p.tool)}</p>
          <div className="flex gap-2">
            <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate(true)}>Approve</Button>
            <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate(false)}>
              Dismiss
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/** The agents' proposals waiting for a person (Sprint 20 #83, #84). Hidden when there are none. */
export function ProposalsPanel({ orgSlug }: { orgSlug: string }) {
  const q = useQuery({
    queryKey: ["agent-proposals", orgSlug],
    queryFn: () => customAgentsApi.listProposals("pending").then((r) => r.data.proposals ?? []),
  });
  const list = q.data ?? [];
  if (list.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Waiting for your approval</CardTitle>
        <p className="text-sm text-muted-foreground">
          Your agents suggest these. Nothing happens until you approve; a suggestion you leave expires after a few days.
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {list.map((p) => <ProposalRow key={p.id} p={p} orgSlug={orgSlug} />)}
      </CardContent>
    </Card>
  );
}
