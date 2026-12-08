"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Search, Store } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { seoApi, type ProfileStatus, type SearchInsights } from "@/lib/api/seo";

const PROFILE_TONE = { connected: "success", not_connected: "neutral", waiting_google: "info", unavailable: "warning" } as const;
const PROFILE_LABEL = { connected: "Connected", not_connected: "Not connected", waiting_google: "Waiting for Google access", unavailable: "Not read just now" } as const;

/**
 * Search Console's connection with its Connect button, and the Business Profile line. The profile
 * is connected in ordering, which keeps the Google token; "Use in MarketFlow" only lets MarketFlow
 * read its reviews and numbers and post to it.
 */
export function SearchStatusCard({ data }: { data: SearchInsights }) {
  const qc = useQueryClient();
  const sc = data.search_console;
  const bp: ProfileStatus = data.business_profile;
  const connect = useMutation({
    mutationFn: () => seoApi.connectSearchConsole(sc.connect_path),
    onSuccess: (url) => {
      window.location.href = url;
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not start the connection. Try again.")),
  });
  const link = useMutation({
    mutationFn: (on: boolean) => (on ? seoApi.linkProfile().then(() => undefined) : seoApi.unlinkProfile()),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["seo"] }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change this just now. Try again.")),
  });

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
        {bp.state === "connected" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={bp.linked ? "outline" : "default"} onClick={() => link.mutate(!bp.linked)} disabled={link.isPending}>
              {bp.linked ? "Stop using in MarketFlow" : "Use in MarketFlow"}
            </Button>
            {bp.review_url && (
              <a className="text-sm text-primary underline" href={bp.review_url} target="_blank" rel="noreferrer">
                Your review link
              </a>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
