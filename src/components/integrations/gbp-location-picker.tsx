"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiErrorMessage } from "@/lib/api/errors";
import { integrationsApi } from "@/lib/api/integrations";

/**
 * The Business Profile locations the connected Google account manages, to choose the one for this
 * business (owner 2026-12-20: MarketFlow holds the connection). Choosing one sets the review link
 * for the customers and starts the review push.
 */
export function GbpLocationPicker({ canManage, onDone }: { canManage: boolean; onDone?: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["gbp-locations"], queryFn: integrationsApi.gbpLocations, staleTime: 60_000, retry: false });
  const choose = useMutation({
    mutationFn: integrationsApi.gbpChooseLocation,
    onSuccess: () => {
      toast.success("Location saved. Reviews and the profile score show here within a few minutes.");
      for (const key of ["gbp-locations", "integrations", "seo", "presence"]) void qc.invalidateQueries({ queryKey: [key] });
      onDone?.();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the location. Try again.")),
  });

  if (q.isLoading) return <Skeleton className="h-16 w-full" />;
  if (q.error) return <p className="text-sm text-destructive">{apiErrorMessage(q.error, "Google did not list your locations just now. Try again in a few minutes.")}</p>;
  const list = q.data ?? [];
  if (list.length === 0) return <p className="text-sm text-muted-foreground">This Google account manages no Business Profile location.</p>;

  return (
    <ul className="space-y-2" aria-label="Business Profile locations">
      {list.map((l) => (
        <li key={l.location} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{l.title}</p>
            {l.address && <p className="truncate text-xs text-muted-foreground">{l.address}</p>}
          </div>
          {l.current ? (
            <span className="text-xs font-medium text-primary">In use</span>
          ) : canManage ? (
            <Button size="sm" variant="outline" disabled={choose.isPending} onClick={() => choose.mutate(l.location)}>
              Use this location
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
