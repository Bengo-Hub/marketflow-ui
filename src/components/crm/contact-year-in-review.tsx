"use client";

import { useQuery } from "@tanstack/react-query";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { teaserCards, useRecapSeason } from "@bengo-hub/shared-ui-lib/recap";
import { useFeature } from "@bengo-hub/shared-ui-lib/subscription";
import { Button, buttonVariants } from "@/components/ui/button";
import { ErrorState, GlassPanel } from "@/components/ui-kit";
import { customerRecapApi } from "@/lib/api/customer-recap";

/**
 * What this contact sees when their Year in Review link opens, so staff can check it (and copy the
 * link for a one-off message) before sending it to everyone. Shown in season on plans with
 * customer_year_recap; the upsell lives on the Campaigns banner, not here.
 */
export function ContactYearInReview({ contactId }: { contactId: string }) {
  const year = useRecapSeason();
  const has = useFeature("customer_year_recap");
  const q = useQuery({
    queryKey: ["contact-year-in-review", contactId, year],
    queryFn: () => customerRecapApi.preview(contactId, year ?? undefined),
    enabled: !!year && has && !!contactId,
    staleTime: 10 * 60_000,
    retry: 1,
  });

  if (!year || !has) return null;

  const data = q.data;
  const cards = teaserCards(data?.recap, 3);
  const url = data?.url;

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy the link. Open the page and copy it from the address bar.");
    }
  };

  return (
    <GlassPanel
      title={`Their ${year} with you`}
      description={data?.recap ? (data.recap.final ? "Final for the year" : "The year so far, as their link shows it") : "Their Year in Review page"}
      actions={
        url ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => void copy()}>
              <Copy /> Copy link
            </Button>
            <a
              href={url}
              target="_blank"
              rel="noreferrer noopener"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ExternalLink /> Open page
            </a>
          </div>
        ) : undefined
      }
    >
      {q.isLoading && <div className="h-20 animate-pulse rounded-xl bg-muted" />}
      {q.isError && <ErrorState message="Could not load their year. Try again in a moment." onRetry={() => void q.refetch()} />}
      {data && !data.recap && (
        <p className="text-sm text-muted-foreground">
          Not enough visits from this contact in {year} for a page yet. Sends skip people without one.
        </p>
      )}
      {data?.recap && cards.length > 0 && (
        <dl className="grid gap-3 sm:grid-cols-3">
          {cards.map((c) => (
            <div key={c.key} className="rounded-xl border border-border bg-background/70 p-3">
              <dt className="text-xs text-muted-foreground">{c.title}</dt>
              <dd className="mt-1 font-display text-xl font-semibold tabular">{c.display}</dd>
              {c.label && <dd className="text-xs text-muted-foreground">{c.label}</dd>}
            </div>
          ))}
        </dl>
      )}
      {data?.recap && !url && (
        <p className="mt-3 text-xs text-muted-foreground">Links to this page are not switched on for your workspace yet.</p>
      )}
    </GlassPanel>
  );
}
