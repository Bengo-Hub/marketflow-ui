"use client";

import { useMutation } from "@tanstack/react-query";
import { Search, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui-kit";
import { GbpLocationPicker } from "@/components/integrations/gbp-location-picker";
import { apiErrorMessage } from "@/lib/api/errors";
import { integrationsApi } from "@/lib/api/integrations";
import { seoApi, type ProfileStatus, type SearchInsights } from "@/lib/api/seo";

const PROFILE_TONE = { connected: "success", not_connected: "neutral", waiting_google: "info", unavailable: "warning" } as const;
const PROFILE_LABEL = { connected: "Connected", not_connected: "Not connected", waiting_google: "Waiting for Google access", unavailable: "Not read just now" } as const;

/**
 * Search Console's connection with its Connect button, and the Business Profile with its own
 * Connect and location choice (owner 2026-12-20: MarketFlow holds the Business Profile connection
 * for every tenant, ordering no longer does).
 */
export function SearchStatusCard({ data, canManage = true }: { data: SearchInsights; canManage?: boolean }) {
  const sc = data.search_console;
  const bp: ProfileStatus = data.business_profile;
  const connect = useMutation({
    mutationFn: () => seoApi.connectSearchConsole(sc.connect_path),
    onSuccess: (url) => {
      window.location.href = url;
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not start the connection. Try again.")),
  });
  const connectProfile = useMutation({
    mutationFn: () => integrationsApi.gbpAuthorizeURL(bp.connect_path || undefined),
    onSuccess: (url) => {
      window.location.href = url;
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not start the connection. Try again.")),
  });
  const canConnectProfile = canManage && bp.state !== "waiting_google" && bp.state !== "unavailable" &&
    (bp.connection === "disconnected" || bp.connection === "reconnect" || !bp.connection) && bp.state !== "connected";

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5" aria-labelledby="sc-title">
        <div className="flex items-center gap-2">
          <Search className="size-5 text-primary" aria-hidden />
          <h2 id="sc-title" className="text-base font-semibold">Google Search Console</h2>
          <ToneBadge tone={sc.connected ? "success" : "neutral"}>{sc.connected ? "Connected" : "Not connected"}</ToneBadge>
        </div>
        <p className="text-sm text-muted-foreground">
          {sc.connected
            ? `Reading ${sc.properties.map((p) => p.label).join(", ")} once a day.`
            : "Your MarketFlow pages are already read through our own property. Connect yours to add your own website."}
        </p>
        <div>
          <Button size="sm" variant={sc.connected ? "outline" : "default"} onClick={() => connect.mutate()} disabled={connect.isPending}>
            {sc.connected ? "Connect another site" : "Connect Search Console"}
          </Button>
        </div>
      </section>
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5" aria-labelledby="bp-title">
        <div className="flex items-center gap-2">
          <Store className="size-5 text-primary" aria-hidden />
          <h2 id="bp-title" className="text-base font-semibold">Google Business Profile</h2>
          <ToneBadge tone={PROFILE_TONE[bp.state]}>{PROFILE_LABEL[bp.state]}</ToneBadge>
        </div>
        <p className="text-sm text-muted-foreground">{bp.message}</p>
        {canConnectProfile && (
          <div>
            <Button size="sm" onClick={() => connectProfile.mutate()} disabled={connectProfile.isPending}>
              {bp.connection === "reconnect" ? "Connect again" : "Connect Business Profile"}
            </Button>
          </div>
        )}
        {bp.connection === "needs_location" && <GbpLocationPicker canManage={canManage} />}
        {bp.state === "connected" && bp.review_url && (
          <a className="text-sm text-primary underline" href={bp.review_url} target="_blank" rel="noreferrer">
            Your review link
          </a>
        )}
      </section>
    </div>
  );
}
