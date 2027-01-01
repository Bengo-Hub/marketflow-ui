"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import type { Tone } from "@/components/ui-kit/status-badge";
import { apiErrorMessage } from "@/lib/api/errors";
import { campaignSetupApi, isExternal, LEAD_PAGE_ITEM, type CampaignSetupItem } from "@/lib/api/campaign-setup";

const STATUS: Record<CampaignSetupItem["status"], { label: string; tone: Tone }> = {
  ok: { label: "Done", tone: "success" },
  action: { label: "To do", tone: "warning" },
  warning: { label: "To improve", tone: "warning" },
  info: { label: "Not needed", tone: "neutral" },
  unknown: { label: "Not read", tone: "neutral" },
};

/** Work that goes on after the answer is looked for this long; every look reads Google again. */
const WORKING_FOR_MS = 5 * 60_000;
const WORKING_REFRESH_MS = 30_000;

const leadPageDone = (items?: CampaignSetupItem[]) => items?.find((i) => i.key === LEAD_PAGE_ITEM)?.status === "ok";

/**
 * Setup list of one Google campaign (growth plan Phase 1): lead page or funnel, booking link,
 * lead form, conversions, logo and privacy link, each done or with the exact page that fixes it.
 */
export function CampaignSetupPanel({ accountId, campaignId, canEdit = false }: { accountId: string; campaignId: string; canEdit?: boolean }) {
  const [working, setWorking] = useState(false);
  const q = useQuery({
    queryKey: ["campaign-setup", accountId, campaignId],
    queryFn: () => campaignSetupApi.get(accountId, campaignId),
    staleTime: 60_000,
    refetchInterval: (query) => (working && !leadPageDone(query.state.data?.items) ? WORKING_REFRESH_MS : false),
  });
  const qc = useQueryClient();
  const leadPage = useMutation({
    mutationFn: () => campaignSetupApi.linkLeadPage(accountId, campaignId),
    onSuccess: (r) => setWorking(!!r.working),
    onSettled: () => {
      for (const key of ["campaign-setup", "ads-optimise", "google-assets"]) void qc.invalidateQueries({ queryKey: [key] });
    },
  });
  useEffect(() => {
    if (!working) return;
    const stop = setTimeout(() => setWorking(false), WORKING_FOR_MS);
    return () => clearTimeout(stop);
  }, [working]);
  const wentOn = !!leadPage.data?.working;
  const arrived = wentOn && leadPageDone(q.data?.items);
  useEffect(() => {
    if (!arrived) return;
    for (const key of ["ads-optimise", "google-assets"]) void qc.invalidateQueries({ queryKey: [key] });
  }, [arrived, qc]);
  const made = wentOn ? undefined : leadPage.data;
  if (q.isSuccess && q.data === null) return null;
  const items = q.data?.items ?? [];
  const left = items.filter((i) => i.status === "action" || i.status === "warning").length;
  return (
    <GlassPanel title="Setup" description={q.isLoading ? "Reading the campaign…" : left === 0 ? "Everything this campaign needs is in place." : `${left} to do on this campaign.`}>
      {q.isError && <p className="text-sm text-destructive">{apiErrorMessage(q.error, "Could not read the campaign's setup")}</p>}
      <ul className="space-y-2">
        {items.map((i) => {
          const s = STATUS[i.status] ?? STATUS.unknown;
          return (
            <li key={i.key} className="flex flex-col gap-2 rounded-2xl border border-border bg-background/60 p-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {i.title} <ToneBadge tone={s.tone}>{s.label}</ToneBadge>
                </p>
                <p className="text-xs text-muted-foreground wrap-break-word">{i.detail}</p>
                {i.key === LEAD_PAGE_ITEM && wentOn && i.status !== "ok" && !leadPage.isPending && (
                  <p role="status" className="mt-2 text-xs">
                    {working
                      ? "Google takes a little longer. MarketFlow goes on by itself, and the result shows here."
                      : "The page is not linked yet. Press the button again to see what Google says."}
                  </p>
                )}
                {i.key === LEAD_PAGE_ITEM && canEdit && i.status !== "ok" && !made?.linked && !working && (
                  <div className="mt-2 space-y-1">
                    <Button size="sm" disabled={leadPage.isPending} onClick={() => leadPage.mutate()}>
                      {leadPage.isPending ? "Making the page..." : "Make and link a lead page"}
                    </Button>
                    <p className="text-xs text-muted-foreground">
                      A page about what this campaign sells, with a form for a name and phone number. The ads open it; where Google takes no new link, a new asset group with the same ads replaces the old one. You can undo both.
                    </p>
                  </div>
                )}
                {i.key === LEAD_PAGE_ITEM && made && (
                  <div role="status" className="mt-2 space-y-1 text-xs">
                    <p>
                      {made.linked > 0 ? "Done. Your ads open " : "The page is ready, but Google did not take it for the ads yet: "}
                      <a href={made.page} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline wrap-break-word">
                        {made.page}
                      </a>
                    </p>
                    {made.refused?.map((why) => (
                      <p key={why} className="text-destructive wrap-break-word">{why}</p>
                    ))}
                  </div>
                )}
                {i.key === LEAD_PAGE_ITEM && leadPage.isError && (
                  <p role="alert" className="mt-2 text-xs text-destructive">{apiErrorMessage(leadPage.error, "Could not make the lead page")}</p>
                )}
              </div>
              {i.link &&
                (isExternal(i.link.url) ? (
                  <a href={i.link.url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
                    {i.link.label} <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                ) : (
                  <Link href={i.link.url} className="shrink-0 text-sm font-medium text-primary underline-offset-2 hover:underline">
                    {i.link.label}
                  </Link>
                ))}
            </li>
          );
        })}
      </ul>
    </GlassPanel>
  );
}
