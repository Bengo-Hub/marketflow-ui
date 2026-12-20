"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/api/errors";
import { integrationsApi } from "@/lib/api/integrations";
import { GbpLocationPicker } from "./gbp-location-picker";

/**
 * Connect the Google Business Profile from the Presence page (owner 2026-12-20: MarketFlow holds
 * the connection for every tenant). Not connected: a Connect button. Connected without a chosen
 * location: the location list. Connected with a location: nothing, the card below shows the profile.
 */
export function GbpConnectPanel({ canManage }: { canManage: boolean }) {
  const list = useQuery({ queryKey: ["integrations"], queryFn: integrationsApi.list, staleTime: 30_000 });
  const row = list.data?.integrations.find((i) => i.provider === "google_business");
  const connected = !!row?.connected;
  const locs = useQuery({ queryKey: ["gbp-locations"], queryFn: integrationsApi.gbpLocations, enabled: connected, staleTime: 60_000, retry: false });
  const connect = useMutation({
    mutationFn: () => integrationsApi.gbpAuthorizeURL(),
    onSuccess: (url) => {
      window.location.href = url;
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not start the connection. Try again.")),
  });

  if (list.isLoading) return null;
  if (!connected) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-4 text-sm">
        <p className="flex-1">Connect your Google Business Profile so MarketFlow can read and answer your reviews and keep the profile complete.</p>
        {canManage ? (
          <Button size="sm" onClick={() => connect.mutate()} disabled={connect.isPending}>
            Connect Business Profile
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">Ask a MarketFlow admin to connect it.</p>
        )}
      </div>
    );
  }
  const chosen = (locs.data ?? []).some((l) => l.current);
  if (locs.isLoading || chosen || locs.error) return null;
  return (
    <div className="space-y-2 rounded-xl border border-border p-4">
      <p className="text-sm font-medium">Pick the location for this business</p>
      <GbpLocationPicker canManage={canManage} />
    </div>
  );
}
