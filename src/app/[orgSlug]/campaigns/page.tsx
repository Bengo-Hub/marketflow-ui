"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Megaphone, Plus } from "lucide-react";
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

// A new campaign starts in the tenant's currency (the form fills it when currency is empty).
const empty: CampaignInput = { name: "", campaign_type: "lead_gen", platform: "meta", channel: "whatsapp", currency: "" };
const label = (v: string) => (v === "sms" ? "SMS" : v === "lead_gen" ? "Lead generation" : v === "re_engagement" ? "Re-engagement" : humanize(v));

function CampaignForm({ initial, id, onDone }: { initial: CampaignInput; id?: string; onDone: () => void }) {
  const save = useSaveCampaign();
  const [f, setF] = useState<CampaignInput>(initial);
  const tenantCurrency = useTenantCurrency();
  const cur = f.currency || tenantCurrency;
  const datesBad = !!(f.start_date && f.end_date && f.end_date < f.start_date);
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
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button
          disabled={!f.name.trim() || datesBad || save.isPending}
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

  const newButton = (
    <Button onClick={() => setEditing({ data: empty })}>
      <Plus />
      New campaign
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Megaphone />}
        title="Campaigns"
        description="Every campaign on Google Ads, Meta and TikTok, and the ones you plan in MarketFlow, with the leads they bring in."
        actions={restricted ? undefined : canCreate ? newButton : <FeatureLock feature="basic_campaigns" mode="block">{newButton}</FeatureLock>}
      />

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
