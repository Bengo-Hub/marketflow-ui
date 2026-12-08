"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import type { Tone } from "@/components/ui-kit/status-badge";
import { apiErrorMessage } from "@/lib/api/errors";
import { campaignSetupApi, isExternal, type CampaignSetupItem } from "@/lib/api/campaign-setup";

const STATUS: Record<CampaignSetupItem["status"], { label: string; tone: Tone }> = {
  ok: { label: "Done", tone: "success" },
  action: { label: "To do", tone: "warning" },
  warning: { label: "To improve", tone: "warning" },
  info: { label: "Not needed", tone: "neutral" },
  unknown: { label: "Not read", tone: "neutral" },
};

/**
 * Setup list of one Google campaign (growth plan Phase 1): lead page or funnel, booking link,
 * lead form, conversions, logo and privacy link, each done or with the exact page that fixes it.
 */
export function CampaignSetupPanel({ accountId, campaignId }: { accountId: string; campaignId: string }) {
  const q = useQuery({ queryKey: ["campaign-setup", accountId, campaignId], queryFn: () => campaignSetupApi.get(accountId, campaignId), staleTime: 60_000 });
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
