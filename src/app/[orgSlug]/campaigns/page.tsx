"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useDebouncedValue } from "@bengo-hub/shared-ui-lib/search";
import { checkAdBudget, type BudgetCheckInput } from "@/lib/api/ads";
import { apiErrorMessage } from "@/lib/api/errors";
import { campaignBudgetInput, needsChange, recommendationText } from "@/lib/ads/budget-check";
import { Megaphone, Plus, Rocket } from "lucide-react";
import { FeatureLock, useAnyFeature } from "@bengo-hub/shared-ui-lib/subscription";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CapsuleTabs, Field, PageHeader, humanize } from "@/components/ui-kit";
import { useSaveCampaign } from "@/hooks/use-campaigns";
import { CAMPAIGN_CHANNELS, CAMPAIGN_PLATFORMS, CAMPAIGN_TYPES, type CampaignInput } from "@/lib/api/campaigns";
import { useAdminLocked, useIsRestricted } from "@/hooks/use-access";
import { useTenantCurrency } from "@/hooks/use-tenant-profile";
import { MoneyInput } from "@bengo-hub/shared-ui-lib/payments";
import { CurrencySelect } from "@/components/money/currency-select";
import { GoogleAdsPanel } from "@/components/campaigns/google-ads-panel";
import { UnifiedCampaigns } from "@/components/campaigns/unified-campaigns";
import { RunAdsDialog } from "@/components/studio/run-ads-dialog";
import { adPreferencesKey } from "@/components/ads/ad-automation-card";
import { adAutomationApi } from "@/lib/api/ad-automation";
import { YearInReviewSendBanner } from "./year-in-review-send-banner";

// A new campaign starts in the tenant's currency (the form fills it when currency is empty).
const empty: CampaignInput = { name: "", campaign_type: "lead_gen", platform: "meta", channel: "whatsapp", currency: "" };
const label = (v: string) => (v === "sms" ? "SMS" : v === "lead_gen" ? "Lead generation" : v === "re_engagement" ? "Re-engagement" : humanize(v));

function CampaignForm({ initial, id, onDone }: { initial: CampaignInput; id?: string; onDone: () => void }) {
  const save = useSaveCampaign();
  const [f, setF] = useState<CampaignInput>(initial);
  const tenantCurrency = useTenantCurrency();
  const cur = f.currency || tenantCurrency;
  const datesBad = !!(f.start_date && f.end_date && f.end_date < f.start_date);
  // Paid campaigns: the daily budget, days and total must fit the platform's lowest daily budget.
  // Debounced as text: a new object each render would restart the debounce.
  const checkKey = useDebouncedValue(
    JSON.stringify(
      campaignBudgetInput({ platform: f.platform, budget_daily: f.budget_daily, budget_total: f.budget_total, currency: cur, start_date: f.start_date, end_date: f.end_date }),
    ),
    400,
  );
  const checkInput = JSON.parse(checkKey) as BudgetCheckInput | null;
  const check = useQuery({
    queryKey: ["ad-budget-check", checkKey],
    queryFn: () => checkAdBudget(checkInput!),
    enabled: !!checkInput && !datesBad,
    retry: false,
  });
  const budget = checkInput ? check.data : undefined;
  const budgetBlocked = !!checkInput && (check.isFetching || needsChange(budget));
  const recommended = budget ? recommendationText(budget) : null;
  const takeRecommended = () => {
    if (!budget) return;
    const daily = budget.platforms[0]?.recommended_daily;
    setF((x) => ({
      ...x,
      budget_daily: x.budget_daily && daily && daily > x.budget_daily ? daily : x.budget_daily,
      budget_total: budget.total_cap > 0 && budget.recommended_cap > budget.total_cap ? budget.recommended_cap : x.budget_total,
    }));
  };
  return (
    <>
      <div className="space-y-4">
        <Field label="Name" required htmlFor="cf-name">
          <Input id="cf-name" value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-medium">Goal</p>
          <CapsuleTabs label="Campaign goal" value={f.campaign_type ?? "lead_gen"} onChange={(v) => setF({ ...f, campaign_type: v })} options={CAMPAIGN_TYPES.map((t) => ({ value: t, label: label(t) }))} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-sm font-medium">Ads run on</p>
            <CapsuleTabs label="Platform" value={f.platform ?? "meta"} onChange={(v) => setF({ ...f, platform: v })} options={CAMPAIGN_PLATFORMS.map((p) => ({ value: p, label: p === "manual" ? "No ads" : humanize(p) }))} />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium">Follow up by</p>
            <CapsuleTabs label="Channel" value={f.channel ?? "whatsapp"} onChange={(v) => setF({ ...f, channel: v })} options={CAMPAIGN_CHANNELS.map((c) => ({ value: c, label: label(c) }))} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Currency" htmlFor="cf-cur">
            <CurrencySelect id="cf-cur" value={cur} onChange={(c) => setF({ ...f, currency: c })} />
          </Field>
          <Field label="Daily budget" htmlFor="cf-bd">
            <MoneyInput id="cf-bd" currency={cur} min={0} value={f.budget_daily ?? null} onChange={(v) => setF({ ...f, budget_daily: v ?? undefined })} />
          </Field>
          <Field label="Total budget" htmlFor="cf-bt">
            <MoneyInput id="cf-bt" currency={cur} min={0} value={f.budget_total ?? null} onChange={(v) => setF({ ...f, budget_total: v ?? undefined })} />
          </Field>
          <Field label="Starts" htmlFor="cf-sd">
            <Input id="cf-sd" type="date" value={f.start_date?.slice(0, 10) ?? ""} onChange={(e) => setF({ ...f, start_date: e.target.value || undefined })} />
          </Field>
          <Field label="Ends" htmlFor="cf-ed" error={datesBad ? "Ends before it starts" : null}>
            <Input id="cf-ed" type="date" value={f.end_date?.slice(0, 10) ?? ""} onChange={(e) => setF({ ...f, end_date: e.target.value || undefined })} />
          </Field>
        </div>
        {budget && !budget.fits && (
          <div role="status" className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
            {budget.problems.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {recommended && (
              <div className="flex flex-wrap items-center gap-2">
                <span>{recommended}</span>
                {(!!f.budget_daily || (budget.total_cap > 0 && budget.recommended_cap > budget.total_cap)) && (
                  <Button size="sm" variant="outline" onClick={takeRecommended}>
                    Use the recommendation
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {budget?.notes.map((n) => (
          <p key={n} className="text-xs text-muted-foreground">{n}</p>
        ))}
        {check.isError && <p className="text-sm text-destructive">{apiErrorMessage(check.error, "Could not check the budget")}</p>}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button
          disabled={!f.name.trim() || datesBad || save.isPending || budgetBlocked || check.isError}
          onClick={() =>
            save.mutate(
              {
                id,
                data: {
                  ...f,
                  name: f.name.trim(),
                  currency: cur,
                  // The API takes RFC 3339 times.
                  start_date: f.start_date ? new Date(`${f.start_date.slice(0, 10)}T00:00:00`).toISOString() : undefined,
                  end_date: f.end_date ? new Date(`${f.end_date.slice(0, 10)}T23:59:59`).toISOString() : undefined,
                },
              },
              { onSuccess: onDone },
            )
          }
        >
          {save.isPending ? "Saving..." : id ? "Save campaign" : "Create campaign"}
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * Campaigns (owner 2026-11-29): one list of every campaign, from the connected Google Ads, Meta
 * and TikTok ad accounts and from MarketFlow, filtered by platform and status, each with its
 * Manage and public View links. New campaign creates a MarketFlow record.
 */
export default function CampaignsPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const canCreate = useAnyFeature("basic_campaigns", "unlimited_campaigns");
  const [editing, setEditing] = useState<{ id?: string; data: CampaignInput } | null>(null);
  // The app reviewer sees results only; pausing a platform campaign and deleting records are an admin's.
  const restricted = useIsRestricted();
  const locked = useAdminLocked();

  // Google-first mode runs Google ads with what I already have, no Studio video needed.
  const prefs = useQuery({ queryKey: adPreferencesKey, queryFn: adAutomationApi.preferences, staleTime: 60_000 });
  const [runGoogle, setRunGoogle] = useState(false);
  const newButton = (
    <Button onClick={() => setEditing({ data: empty })}>
      <Plus />
      New campaign
    </Button>
  );
  const actions = (
    <div className="flex flex-wrap gap-2">
      {!locked && prefs.data?.google_first && (
        <Button variant="outline" onClick={() => setRunGoogle(true)}>
          <Rocket />
          Run Google ads
        </Button>
      )}
      {canCreate ? newButton : <FeatureLock feature="basic_campaigns" mode="block">{newButton}</FeatureLock>}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Megaphone />}
        title="Ads and campaigns"
        description="Every campaign on Google Ads, Meta and TikTok, and the ones you plan in MarketFlow, with the leads they bring in."
        actions={restricted ? undefined : actions}
      />
      {runGoogle && <RunAdsDialog open={runGoogle} onOpenChange={setRunGoogle} versionId="" />}

      {!restricted && <YearInReviewSendBanner />}

      <UnifiedCampaigns orgSlug={orgSlug} isAdmin={!locked} restricted={restricted} />

      <GoogleAdsPanel orgSlug={orgSlug} canEdit={!locked} results={false} />

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit campaign" : "New campaign"}</DialogTitle>
          </DialogHeader>
          {editing && <CampaignForm key={editing.id ?? "new"} initial={editing.data} id={editing.id} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
