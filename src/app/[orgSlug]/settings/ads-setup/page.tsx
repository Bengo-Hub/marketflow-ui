"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import { AdAccountChoiceCard } from "@/components/ads/ad-account-choice";
import { AdAutomationCard } from "@/components/ads/ad-automation-card";
import { AccountChecklist } from "@/components/ads/account-checklist";
import { ProviderLogo } from "@/components/providers/provider-logo";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui-kit";
import { adsSetupApi } from "@/lib/api/ads-setup";
import { cn } from "@/lib/utils";

type Platform = "google" | "meta" | "tiktok";

/** Each ad platform's tab, with its official logo (owner, 2026-12-07: one tab per provider). */
const PLATFORMS: { id: Platform; name: string; slug: string; color: string; brand: string }[] = [
  { id: "google", name: "Google Ads", slug: "googleads", color: "4285F4", brand: "#4285F4" },
  { id: "meta", name: "Meta", slug: "meta", color: "0866FF", brand: "#0866FF" },
  { id: "tiktok", name: "TikTok", slug: "tiktok", color: "000000", brand: "#25F4EE" },
];

/** Item 65 (owner, 2026-11-24): what each connected ad account still needs, in plain words. */
export default function AdsSetupPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const q = useQuery({ queryKey: ["ads-setup-accounts", orgSlug], queryFn: adsSetupApi.accounts, staleTime: 60_000 });
  const integrations = <Link className="underline" href={`/${orgSlug}/settings/integrations`}>Open Integrations</Link>;
  const connected = PLATFORMS.filter((p) => q.data?.some((a) => a.platform === p.id));
  const [picked, setPicked] = useState<Platform | null>(null);
  const tab = picked && connected.some((p) => p.id === picked) ? picked : connected[0]?.id;
  const accounts = q.data?.filter((a) => a.platform === tab) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<ListChecks />}
        title="Ads setup"
        description="What each of your ad accounts needs before ads work well. Start at the top: press the button where there is one, or follow the numbered steps. You see each change before it happens."
      />
      <AdAccountChoiceCard />
      {q.isLoading && <div className="glass h-64 animate-pulse rounded-[1.25rem]" aria-busy />}
      {q.isError && <ErrorState message="Could not load your ad accounts." onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && (
        <EmptyState icon={<ListChecks />} title="No ad account connected" description="Connect Google Ads, Meta or TikTok first." action={integrations} />
      )}
      {connected.length > 0 && (
        <div role="tablist" aria-label="Ad platform" className="flex flex-wrap gap-2">
          {connected.map((p) => (
            <button
              key={p.id}
              role="tab"
              type="button"
              aria-selected={tab === p.id}
              onClick={() => setPicked(p.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                tab === p.id ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <ProviderLogo slug={p.slug} color={p.color} brandColor={p.brand} name={p.name} size={20} className="p-0 ring-0 bg-transparent" />
              {p.name}
            </button>
          ))}
        </div>
      )}
      {tab && (
        <div role="tabpanel" className="space-y-6">
          <AdAutomationCard platform={tab} />
          {accounts.map((a) =>
            a.status === "active" ? (
              <AccountChecklist key={a.connected_account_id} account={a} />
            ) : (
              <p key={a.connected_account_id} className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                {a.name} needs connecting again. {integrations}
              </p>
            ),
          )}
        </div>
      )}
    </div>
  );
}
