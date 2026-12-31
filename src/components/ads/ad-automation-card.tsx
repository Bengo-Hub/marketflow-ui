"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { GlassPanel } from "@/components/ui-kit";
import { LockedList, UpgradeLink } from "@/components/billing/plan-notes";
import { useAdminLocked } from "@/hooks/use-access";
import { AD_PREFERENCE_DEFAULTS, AD_SWITCHES, GOOGLE_FIRST_SWITCHES, adAutomationApi, type AdPreferences } from "@/lib/api/ad-automation";
import { apiErrorMessage } from "@/lib/api/errors";
import { lockedFor } from "@/lib/api/plan-limits";

export const adPreferencesKey = ["ads-preferences"] as const;

/**
 * Ad automation (plan M2): whether pictures Google makes for my campaigns join Brand images after
 * I approve them or straight away, and the Meta and TikTok automatic creative and audience
 * switches. A switch my plan leaves out names the plan that adds it and stays off.
 */
/** platform shows one platform's settings only (the Ads setup page has a tab per platform). */
const PLATFORM_NAME = { google: "Google", meta: "Meta", tiktok: "TikTok" } as const;

export function AdAutomationCard({ platform }: { platform?: "google" | "meta" | "tiktok" } = {}) {
  const qc = useQueryClient();
  const locked = useAdminLocked();
  const q = useQuery({ queryKey: adPreferencesKey, queryFn: adAutomationApi.preferences, staleTime: 60_000 });
  const save = useMutation({
    mutationFn: (p: Partial<Omit<AdPreferences, "locked">>) => adAutomationApi.save(p),
    onSuccess: (saved) => {
      qc.setQueryData(adPreferencesKey, saved);
      toast.success("Ad automation saved");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the ad automation settings")),
  });
  // The API does not offer this yet.
  if (q.isSuccess && q.data === null) return null;
  const p = q.data ?? AD_PREFERENCE_DEFAULTS;
  const busy = q.isLoading || save.isPending || locked;
  const shareLock = lockedFor(p.locked, "google_images_share");
  const google = !platform || platform === "google";
  const switches = AD_SWITCHES.filter((s) => !platform || s.key.startsWith(platform + "_"));
  const shown = new Set(["google_images_share", ...AD_SWITCHES.map((s) => s.key), ...GOOGLE_FIRST_SWITCHES.map((s) => s.key)]);
  if (!google && switches.length === 0) return null;

  return (
    <GlassPanel title="Ad automation" description={platform ? `What ${PLATFORM_NAME[platform]} may do with my ads on its own.` : "What Google, Meta and TikTok may do with my ads on their own."}>
      {q.isError && <p className="mb-3 text-sm text-destructive">{apiErrorMessage(q.error, "Could not load the ad automation settings")}</p>}
      <div className="space-y-3">
        {p.auto_setup !== undefined && (
          <div className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-background/60 p-4">
            <div>
              <p className="text-sm font-medium">Set up my ad accounts by itself</p>
              <p className="text-xs text-muted-foreground">
                MarketFlow makes and links what costs nothing, on all my connected ad accounts: lead tracking, goals, the pixel, the call button and the lead form. Spending limits, payments and terms always wait for me.
              </p>
            </div>
            <Switch checked={p.auto_setup} disabled={busy} onCheckedChange={(v: boolean) => save.mutate({ auto_setup: v })} aria-label="Set up my ad accounts by itself" />
          </div>
        )}
        {google && (<>
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-background/60 p-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium">Google-made images</p>
            <p className="text-xs text-muted-foreground">Pictures Google makes for my campaigns can join my Brand images, so my other ads use them too.</p>
            {shareLock && (
              <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                <Lock className="size-3.5" aria-hidden /> Adding them automatically comes with the {shareLock.plan} plan. <UpgradeLink />
              </p>
            )}
          </div>
          <Select
            value={p.google_images_share}
            disabled={busy}
            onValueChange={(v) => save.mutate({ google_images_share: v as AdPreferences["google_images_share"] })}
          >
            <SelectTrigger className="w-full sm:w-52" aria-label="Google-made images">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="approve">Approve first</SelectItem>
              <SelectItem value="auto" disabled={!!shareLock}>
                Add automatically
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-background/60 p-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium">Google&apos;s suggestions that cost nothing</p>
            <p className="text-xs text-muted-foreground">
              Sitelinks, callouts, my phone number, search ad texts and ad rotation. Applied on their own with Undo, or held for my approval. Changes to what I spend always wait for me.
            </p>
          </div>
          <Select
            value={p.google_recommendations}
            disabled={busy}
            onValueChange={(v) => save.mutate({ google_recommendations: v as AdPreferences["google_recommendations"] })}
          >
            <SelectTrigger className="w-full sm:w-52" aria-label="Google's suggestions that cost nothing">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Apply automatically</SelectItem>
              <SelectItem value="approve">Approve first</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {GOOGLE_FIRST_SWITCHES.map((s) => {
          const off = s.key === "google_first_all_pictures" && !p.google_first;
          return (
            <div key={s.key} className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-background/60 p-4">
              <div>
                <p className="text-sm font-medium">{s.label}</p>
                <p className="text-xs text-muted-foreground">{s.help}</p>
                {off && <p className="mt-1 text-xs text-muted-foreground">Applies once Google-first mode is on.</p>}
              </div>
              <Switch
                checked={!!p[s.key]}
                disabled={busy}
                onCheckedChange={(v: boolean) => save.mutate({ [s.key]: v })}
                aria-label={s.label}
              />
            </div>
          );
        })}
        </>)}
        {switches.map((s) => {
          const lock = lockedFor(p.locked, s.key);
          return (
            <div key={s.key} className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-background/60 p-4">
              <div>
                <p className="text-sm font-medium">{s.label}</p>
                <p className="text-xs text-muted-foreground">{s.help}</p>
                {lock && (
                  <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    <Lock className="size-3.5" aria-hidden /> Comes with the {lock.plan} plan. <UpgradeLink />
                  </p>
                )}
              </div>
              <Switch
                checked={lock ? false : p[s.key]}
                disabled={busy || !!lock}
                onCheckedChange={(v: boolean) => save.mutate({ [s.key]: v })}
                aria-label={s.label}
              />
            </div>
          );
        })}
      </div>
      {google && <LockedList locked={p.locked?.filter((l) => !shown.has(l.feature))} className="mt-3" />}
    </GlassPanel>
  );
}
